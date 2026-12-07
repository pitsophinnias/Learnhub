// =============================================
// LearnHub — AI Engine  (ai_engine.js)
// Routes all HuggingFace calls through the
// local Express proxy (/api/ai/generate) to
// avoid CORS blocks when running on localhost.
// Include this BEFORE exam_arena.js / study_plans.js
// =============================================

const AI_ENGINE = (() => {

    // ── Config ────────────────────────────────────────────────────
    // All calls go to our own server, not HuggingFace directly.
    // The server holds the HF token and forwards the request.
    const PROXY_URL     = '/api/ai/generate';
    const INFER_TIMEOUT = 60_000;   // ms — generous for cold HF starts
    const CALL_GAP_MS   = 400;      // ms between sequential calls

    // ── Difficulty label map ──────────────────────────────────────
    const DIFF_LABEL = {
        basic:        'Basic',
        application:  'Application',
        'exam-style': 'Exam-Style',
    };

    // ── Sleep helper ──────────────────────────────────────────────
    const _sleep = ms => new Promise(r => setTimeout(r, ms));

    // ── Scoped logger ─────────────────────────────────────────────
    const _log = (() => {
        const t  = () => new Date().toLocaleTimeString();
        const pre = (lvl) => `%c[LearnHub · AI Engine · ${t()}] ${lvl}`;
        const styles = {
            info: 'color:#60A5FA;font-weight:600',
            ok:   'color:#34D399;font-weight:700',
            warn: 'color:#FBBF24;font-weight:700',
            err:  'color:#F87171;font-weight:700',
            ai:   'color:#22D3EE;font-weight:600',
        };
        return {
            info:  (...a) => console.info( pre('ℹ️ '),  styles.info, ...a),
            ok:    (...a) => console.log(  pre('✅'),   styles.ok,   ...a),
            warn:  (...a) => console.warn( pre('⚠️ '),  styles.warn, ...a),
            error: (...a) => console.error(pre('❌'),   styles.err,  ...a),
            ai:    (...a) => console.log(  pre('🤖'),   styles.ai,   ...a),
        };
    })();

    // ── Internal: call the local proxy ───────────────────────────
    // POST /api/ai/generate  { subject, difficulty, previousQuestions }
    // Returns { question, options[], correct, explanation, source }
    // or throws on error.
    // Errors that no retry will fix: stop the whole batch on these.
    const FATAL = ['ai_quota', 'ai_auth', 'ai_not_configured', 'daily_limit', 'session'];
    const MAX_WAITS = 2;   // retries after a 503 "model loading" or 429 rate limit

    function _fatal(code, message) {
        const err = new Error(message);
        err.code = code;
        return err;
    }

    async function _callProxy(subject, difficulty, previousQuestions = [], waits = 0) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), INFER_TIMEOUT);
        _log.ai(`→ POST ${PROXY_URL}  subject=${subject}  difficulty=${difficulty}  prev=${previousQuestions.length}`);

        try {
            const t0  = Date.now();
            const res = await fetch(PROXY_URL, {
                method:  'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + localStorage.getItem('studentToken') },
                body:    JSON.stringify({ subject, difficulty, previousQuestions }),
                signal:  controller.signal,
            });

            clearTimeout(timer);
            _log.ai(`← HTTP ${res.status} in ${Date.now() - t0}ms`);

            if (res.status === 401 || res.status === 403) {
                throw _fatal('session', 'Student session has ended');
            }

            if (res.status === 503 || res.status === 429) {
                const body = await res.json().catch(() => ({}));
                if (FATAL.includes(body.error)) {
                    throw _fatal(body.error, `AI unavailable (${body.error})`);
                }
                if (waits >= MAX_WAITS) throw new Error(`Proxy ${res.status}: gave up after ${waits} retries`);
                // 503: the model is loading. 429: the provider is rate limiting.
                const wait = res.status === 503
                    ? Math.min((body.retryAfter || 20) * 1000, 60_000)
                    : 6000;
                _log.warn(`HTTP ${res.status}. Waiting ${wait / 1000}s then retrying…`);
                await _sleep(wait);
                return _callProxy(subject, difficulty, previousQuestions, waits + 1);
            }

            if (!res.ok) {
                const errText = await res.text().catch(() => res.statusText);
                throw new Error(`Proxy ${res.status}: ${errText}`);
            }

            const q = await res.json();
            // Proxy returns a ready-to-use question object — validate it
            if (!q.question || !Array.isArray(q.options) || q.correct === undefined) {
                throw new Error(`Proxy returned malformed question: ${JSON.stringify(q).slice(0, 120)}`);
            }
            _log.ok(`Question received: "${q.question.slice(0, 60)}…"  Answer: option[${q.correct}]`);
            return q;

        } catch (err) {
            clearTimeout(timer);
            if (err.name === 'AbortError') {
                _log.error(`Request aborted after ${INFER_TIMEOUT}ms timeout.`);
                throw new Error('AI request timed out');
            }
            throw err;
        }
    }

    // ── Public: generate a batch sequentially ────────────────────
    // Never throws. Returns however many questions succeed.
    // Passes all previously generated question stems to the model
    // each time so it knows not to repeat itself.
    // onProgress(done, total) called after each attempt.
    async function generateBatch(subject, difficulty, count = 5, onProgress = null) {
        const results = [];
        // Track question stems generated this batch to prevent repeats
        const generatedStems = [];
        _log.info(`generateBatch: ${count} Qs | subject=${subject} | difficulty=${difficulty}`);

        for (let i = 0; i < count; i++) {
            _log.ai(`Generating Q${i + 1}/${count}… (${generatedStems.length} already generated)`);
            let accepted = false;
            let attempts = 0;
            while (!accepted && attempts < 3) {
                attempts++;
                try {
                    const q = await _callProxy(subject, difficulty, generatedStems);

                    // Deduplicate: skip if this question stem was already generated this batch
                    const stemNorm = q.question.trim().toLowerCase().slice(0, 60);
                    const isDuplicate = generatedStems.some(s =>
                        s.trim().toLowerCase().slice(0, 60) === stemNorm
                    );

                    if (isDuplicate) {
                        _log.warn(`Q${i + 1} attempt ${attempts}: duplicate detected — retrying`);
                        await _sleep(CALL_GAP_MS);
                        continue;
                    }

                    q.difficulty = difficulty;
                    q.subject    = subject;
                    q.source     = 'ai';
                    results.push(q);
                    generatedStems.push(q.question);
                    _log.ok(`Q${i + 1}/${count} ready: "${q.question.slice(0, 55)}…"`);
                    accepted = true;

                } catch (err) {
                    if (FATAL.includes(err.code)) {
                        _log.warn(`AI unavailable (${err.code}) — stopping the batch, the static bank will be used.`);
                        if (onProgress) onProgress(count, count);
                        return results;
                    }
                    // 422 means the server rejected the question (e.g. diagram reference) — retry
                    if (err.message && err.message.includes('422')) {
                        _log.warn(`Q${i + 1} attempt ${attempts}: server rejected question (diagram/parse) — retrying`);
                        await _sleep(CALL_GAP_MS);
                    } else {
                        _log.error(`Q${i + 1} failed: ${err.message}`);
                        break; // Non-retryable error
                    }
                }
            }
            if (!accepted) {
                _log.warn(`Q${i + 1}: could not get a valid question after ${attempts} attempts — skipping`);
            }

            if (onProgress) onProgress(i + 1, count);
            if (i < count - 1) await _sleep(CALL_GAP_MS);
        }

        _log.ok(`generateBatch done: ${results.length}/${count} unique questions generated.`);
        return results;
    }

    // ── Public: single question convenience wrapper ───────────────
    async function generateMCQ(subject, difficulty) {
        const batch = await generateBatch(subject, difficulty, 1);
        if (!batch.length) throw new Error('generateMCQ: no result');
        return batch[0];
    }

    // ── Public: textbook recommendation ──────────────────────────
    async function recommendResource(subject, topic) {
        try {
            const res = await fetch('/api/ai/recommend', {
                method:  'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + localStorage.getItem('studentToken') },
                body:    JSON.stringify({ subject, topic }),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            return data.recommendation || `See your Cambridge IGCSE ${subject} textbook for: ${topic}.`;
        } catch (err) {
            _log.warn(`recommendResource failed: ${err.message}`);
            return `See your Cambridge IGCSE ${subject} textbook for: ${topic}.`;
        }
    }

    return { generateMCQ, generateBatch, recommendResource };

})();
