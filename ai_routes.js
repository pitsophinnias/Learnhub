// =============================================
// LearnHub — AI Proxy Routes  (ai_routes.js)
// Uses the HuggingFace Inference Providers
// router (router.huggingface.co) by default,
// an OpenAI-compatible chat completions API.
//
// Every call spends the HF account's
// Inference Providers credits. When they run
// out, HF answers 402 and the AI features
// fall back to the built-in question banks.
//
// Mount in server.js (already done):
//   const aiRoutes = require('./ai_routes');
//   app.use('/api/ai', aiRoutes);
// =============================================

const express = require('express');
const https   = require('https');
const http    = require('http');
const router  = express.Router();

// ── Config ────────────────────────────────────────────────────────
// Any OpenAI-compatible chat completions endpoint works. By default this
// is the HuggingFace router, authenticated with HF_TOKEN. To use another
// provider, set AI_API_URL, AI_API_KEY and AI_MODEL in .env.
const AI_URL   = new URL(process.env.AI_API_URL || 'https://router.huggingface.co/v1/chat/completions');
const AI_KEY   = process.env.AI_API_KEY || process.env.HF_TOKEN;
const AI_MODEL = process.env.AI_MODEL || process.env.HF_MODEL || 'meta-llama/Llama-3.1-8B-Instruct';

if (!AI_KEY) console.warn('[AI Proxy] No AI key set (HF_TOKEN or AI_API_KEY). AI features will be unavailable.');

// ── Difficulty labels ─────────────────────────────────────────────
const DIFF_LABEL = {
    basic:        'Basic',
    application:  'Application',
    'exam-style': 'Exam-Style',
};

// Errors that no retry will fix. The client stops asking when it sees one.
const FATAL = ['ai_quota', 'ai_auth', 'ai_not_configured'];
function aiError(code, detail) {
    const err = new Error(detail);
    err.code = code;
    return err;
}

// ── Internal: POST to the provider (chat completions) ─────────────
function callHF(messages) {
    return new Promise((resolve, reject) => {
        if (!AI_KEY) return reject(aiError('ai_not_configured', 'No AI key is set'));
        const body = JSON.stringify({
            model:       AI_MODEL,
            messages:    messages,
            max_tokens:  400,
            temperature: 0.75,
            top_p:       0.9,
            stream:      false,
        });

        const req = (AI_URL.protocol === 'http:' ? http : https).request(AI_URL, {
            method:   'POST',
            headers: {
                'Authorization': `Bearer ${AI_KEY}`,
                'Content-Type':  'application/json',
                'Content-Length': Buffer.byteLength(body),
            },
        }, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                console.log(`[AI Proxy] ${AI_URL.hostname}: HTTP ${res.statusCode} (${data.length} bytes)`);

                // No credits left on the account: retrying will not help
                if (res.statusCode === 402) {
                    return reject(aiError('ai_quota', `Provider 402: ${data.slice(0, 200)}`));
                }
                // Key missing, wrong or without inference permission
                if (res.statusCode === 401 || res.statusCode === 403) {
                    return reject(aiError('ai_auth', `Provider ${res.statusCode}: ${data.slice(0, 200)}`));
                }

                if (res.statusCode === 503) {
                    let parsed = {};
                    try { parsed = JSON.parse(data); } catch (_) {}
                    const err = new Error('model_loading');
                    err.retryAfter = parsed.estimated_time || 20;
                    return reject(err);
                }

                if (res.statusCode === 429) {
                    const err = new Error('rate_limited');
                    err.status = 429;
                    return reject(err);
                }

                if (res.statusCode !== 200) {
                    return reject(new Error(`HF ${res.statusCode}: ${data.slice(0, 300)}`));
                }

                try {
                    const json    = JSON.parse(data);
                    const content = json.choices?.[0]?.message?.content;
                    if (!content) return reject(new Error('HF returned no content in response'));
                    resolve(content.trim());
                } catch (e) {
                    reject(new Error(`HF response not valid JSON: ${data.slice(0, 100)}`));
                }
            });
        });

        req.on('error', reject);
        req.setTimeout(55_000, () => req.destroy(new Error('HF request timed out')));
        req.write(body);
        req.end();
    });
}

// ── MCQ system prompt ─────────────────────────────────────────────
const SYSTEM_PROMPT =
    'You are an IGCSE exam question writer creating TEXT-ONLY multiple choice questions. ' +
    'CRITICAL RULES — follow every one without exception: ' +
    '(1) NEVER reference a diagram, figure, graph, image, map, chart, or table. ' +
    '(2) NEVER start with "The diagram below", "The figure shows", "Refer to", ' +
    '"Look at", "The graph shows", "The table shows", or similar. ' +
    '(3) Every question must be fully self-contained — answerable from text alone. ' +
    '(4) All four answer options A B C D MUST be different from each other. ' +
    'Never repeat the same value or text in more than one option. ' +
    'Each wrong option must be a plausible but distinct incorrect answer. ' +
    '(5) Use EXACTLY this format and nothing else:\n\n' +
    'Question: <question text — no diagram or visual references>\n' +
    'A. <option>\n' +
    'B. <option>\n' +
    'C. <option>\n' +
    'D. <option>\n' +
    'Answer: <A or B or C or D>\n' +
    'Explanation: <one sentence explaining the correct answer>';

function buildUserMessage(subject, difficulty, previousQuestions) {
    const diff = DIFF_LABEL[difficulty] || difficulty;
    let msg = `Generate ONE ${diff}-difficulty IGCSE multiple choice question for ${subject}. `
            + `The question MUST be fully answerable from text alone — no diagrams, graphs, figures, maps, or images.`;
    if (previousQuestions && previousQuestions.length > 0) {
        msg += `\n\nDo NOT repeat any of these questions that have already been generated:\n`;
        previousQuestions.forEach((q, i) => {
            msg += `${i + 1}. ${q}\n`;
        });
        msg += `\nGenerate a completely different question on a different topic.`;
    }
    return msg;
}

// ── MCQ parser ────────────────────────────────────────────────────
function parseMCQ(raw, difficulty) {
    if (!raw || raw.length < 30) return null;

    const text = raw
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .trim();

    const qMatch = text.match(
        /(?:Question|Q)[:\s]+(.+?)(?=\n\s*[A-D][.)]\s|\n\s*Answer\s*:)/is
    );
    const question = qMatch ? qMatch[1].replace(/\n/g, ' ').trim() : null;

    function extractOpt(letter, nextLetter) {
        const stop = nextLetter
            ? `(?=\\n\\s*${nextLetter}[.)])`
            : `(?=\\n\\s*(?:Answer|Explanation)\\s*:|$)`;
        const re = new RegExp(`(?:^|\\n)\\s*${letter}[.):]\\s*(.+?)${stop}`, 'is');
        const m  = text.match(re);
        return m ? m[1].replace(/\n/g, ' ').trim() : null;
    }

    const optA = extractOpt('A', 'B');
    const optB = extractOpt('B', 'C');
    const optC = extractOpt('C', 'D');
    const optD = extractOpt('D', null);

    const ansMatch  = text.match(/Answer\s*[:\-]\s*([A-D])/i);
    const ansLetter = ansMatch ? ansMatch[1].toUpperCase() : null;

    const expMatch    = text.match(/Explanation\s*[:\-]\s*(.+?)(?:\n|$)/is);
    const explanation = expMatch ? expMatch[1].replace(/\n/g, ' ').trim() : null;

    if (!question || !optA || !optB || !optC || !optD || !ansLetter) {
        console.warn('[AI Proxy] Parse failed:', { question, optA, optB, optC, optD, ansLetter });
        console.warn('[AI Proxy] Raw:\n', raw.slice(0, 400));
        return null;
    }

    // Reject questions that reference a visual the student can't see
    const DIAGRAM_PATTERNS = [
        /the diagram (below|above|shows)/i,
        /the figure (below|above|shows)/i,
        /the graph (below|above|shows)/i,
        /the table (below|above|shows)/i,
        /the map (below|above|shows)/i,
        /the chart (below|above|shows)/i,
        /refer to (the )?(diagram|figure|graph|table|image)/i,
        /look at (the )?(diagram|figure|graph|table|image)/i,
        /as shown in/i,
        /shown below/i,
        /shown above/i,
        /in the (diagram|figure|image|graph|table)/i,
    ];
    const hasDiagramRef = DIAGRAM_PATTERNS.some(p => p.test(question));
    if (hasDiagramRef) {
        console.warn('[AI Proxy] Rejected diagram-dependent question:', question.slice(0, 80));
        return null;
    }

    const opts       = [optA, optB, optC, optD];
    const correctIdx = { A: 0, B: 1, C: 2, D: 3 }[ansLetter];

    // Reject if any two options are identical (guards against model generating duplicates)
    const uniqueOpts = new Set(opts.map(o => o.trim().toLowerCase()));
    if (uniqueOpts.size < 4) {
        console.warn('[AI Proxy] Rejected: duplicate options detected:', opts);
        return null;
    }

    // Shuffle options so the correct answer is in a random position
    const indexed = opts.map((v, i) => ({ v, orig: i }));
    for (let i = indexed.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
    }

    return {
        question:    question,
        options:     indexed.map(x => x.v),
        correct:     indexed.findIndex(x => x.orig === correctIdx),
        explanation: explanation || 'Refer to your IGCSE textbook for this topic.',
        difficulty:  difficulty,
        source:      'ai',
    };
}

// ── Daily limits per student ──────────────────────────────────────
// Held in memory, so a server restart resets the counts.
const LIMITS = { chat: 20, questions: 200 };
let usageDay = '';
const usage = new Map();

function limit(kind) {
    return (req, res, next) => {
        const today = new Date().toISOString().slice(0, 10);
        if (today !== usageDay) { usage.clear(); usageDay = today; }
        const key  = kind + ':' + req.student.id;
        const used = usage.get(key) || 0;
        if (used >= LIMITS[kind]) {
            return res.status(429).json({ error: 'daily_limit', limit: LIMITS[kind] });
        }
        usage.set(key, used + 1);
        req.refundUse = () => usage.set(key, usage.get(key) - 1);
        next();
    };
}

// ── POST /api/ai/chat ─ dashboard AI Tutor ────────────────────────
const TUTOR_PROMPT =
    'You are the LearnHub AI Tutor for secondary school students in Lesotho studying for LGCSE and IGCSE. ' +
    'Explain clearly and briefly, in under 150 words, using plain text without markdown. ' +
    'Help only with school subjects and study skills. If you are not sure of a fact, say so.';

router.post('/chat', (req, res, next) => {
    // Validate before counting the message against the limit
    const list = req.body?.messages;
    const valid = Array.isArray(list) && list.length > 0 && list.length <= 7 &&
        list.every(m => ['user', 'assistant'].includes(m?.role) &&
            typeof m.content === 'string' && m.content.trim() && m.content.length <= 2000) &&
        list[list.length - 1].role === 'user' && list[list.length - 1].content.length <= 500;
    if (!valid) return res.status(400).json({ error: 'Invalid message' });
    next();
}, limit('chat'), async (req, res) => {
    const history = req.body.messages.map(({ role, content }) => ({ role, content }));
    try {
        const reply = await callHF([{ role: 'system', content: TUTOR_PROMPT }, ...history]);
        if (!reply) throw new Error('Empty reply');
        res.json({ reply });
    } catch (err) {
        req.refundUse();
        console.error('[AI Proxy] Chat error:', err.message);
        res.status(503).json({ error: FATAL.includes(err.code) ? err.code : 'unavailable' });
    }
});

// ── POST /api/ai/generate ─────────────────────────────────────────
router.post('/generate', limit('questions'), async (req, res) => {
    const { subject, difficulty } = req.body || {};
    const previousQuestions = req.body?.previousQuestions || [];
    const valid = typeof subject === 'string' && subject.trim() && subject.length <= 60 &&
        Object.hasOwn(DIFF_LABEL, difficulty) &&
        Array.isArray(previousQuestions) && previousQuestions.length <= 20 &&
        previousQuestions.every(q => typeof q === 'string' && q.length <= 1000);
    if (!valid) {
        req.refundUse();
        return res.status(400).json({ error: 'subject, difficulty or previousQuestions is invalid' });
    }

    console.log(`[AI Proxy] /generate  subject=${subject}  difficulty=${difficulty}  model=${AI_MODEL}  prev=${(previousQuestions||[]).length}`);

    const messages = [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user',   content: buildUserMessage(subject, difficulty, previousQuestions || []) },
    ];

    try {
        const raw    = await callHF(messages);
        const parsed = parseMCQ(raw, difficulty);

        if (!parsed) {
            console.warn('[AI Proxy] Parse returned null — sending 422');
            return res.status(422).json({ error: 'Model output could not be parsed', raw: raw.slice(0, 300) });
        }

        console.log(`[AI Proxy] ✅ "${parsed.question.slice(0, 65)}…"`);
        return res.json(parsed);

    } catch (err) {
        // A failed request should not use up the student's daily allowance
        req.refundUse();
        if (FATAL.includes(err.code)) {
            console.error('[AI Proxy] AI unavailable:', err.message);
            return res.status(503).json({ error: err.code });
        }
        if (err.message === 'model_loading') {
            console.warn(`[AI Proxy] Model loading — retry in ${err.retryAfter}s`);
            return res.status(503).json({ error: 'model_loading', retryAfter: err.retryAfter });
        }
        if (err.status === 429) {
            console.warn('[AI Proxy] Rate limited (429)');
            return res.status(429).json({ error: 'rate_limited' });
        }
        console.error('[AI Proxy] Error:', err.message);
        return res.status(502).json({ error: 'ai_error' });
    }
});

// ── POST /api/ai/recommend ────────────────────────────────────────
router.post('/recommend', limit('questions'), async (req, res) => {
    const { subject, topic } = req.body || {};
    if (!subject || !topic) {
        return res.status(400).json({ error: 'subject and topic required' });
    }

    const messages = [
        { role: 'system', content: 'You recommend Cambridge IGCSE textbooks. Reply with just the book title and chapter — one sentence.' },
        { role: 'user',   content: `Recommend the textbook and chapter for "${topic}" in ${subject}.` },
    ];

    try {
        const raw = await callHF(messages);
        return res.json({ recommendation: raw || `See your Cambridge IGCSE ${subject} textbook for: ${topic}.` });
    } catch (_) {
        return res.json({ recommendation: `See your Cambridge IGCSE ${subject} textbook for: ${topic}.` });
    }
});

module.exports = router;