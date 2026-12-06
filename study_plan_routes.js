// Study plans. The page's whole plan object is stored in study_plans.plan_data.
// The server decides who may create a plan and what it costs.
const express = require('express');

const PRO_COST = 20;
const TICK_COST = 1;
const QUIZ_COST = 5;

class Refused extends Error {}

const list = v => (Array.isArray(v) ? v : []);
const tasksOf = plan => list(plan.weeksData).flatMap(w => list(w?.days)).flatMap(d => list(d?.tasks));

function validPlan(p) {
    return p && Array.isArray(p.subjects) && p.subjects.length > 0 &&
        p.subjects.every(s => typeof s === 'string' && s.length <= 80) &&
        Number.isInteger(p.weeks) && p.weeks >= 1 && p.weeks <= 12 &&
        Array.isArray(p.weeksData) && p.weeksData.length === p.weeks;
}

// What has already been charged for or recorded. Kept under _server, which the
// browser never controls.
function stateOf(plan, previous) {
    const ticked = new Set(previous?.ticked || []);
    tasksOf(plan).forEach(t => { if (t.done && t.uid) ticked.add(String(t.uid)); });
    return {
        ticked: [...ticked],
        quizzes: Math.max(previous?.quizzes || 0, list(plan.quizHistory).length),
        marks: Math.max(previous?.marks || 0, list(plan.marksHistory).length),
    };
}

const forBrowser = row => {
    const { _server, ...plan } = row.plan_data;
    return { ...plan, serverId: row.id };
};

module.exports = function makeStudyPlanRouter(pool, authenticateStudent) {
    const router = express.Router();

    // Run work in a transaction with the student's row locked
    async function withStudent(req, res, work) {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const student = (await client.query(
                `SELECT s.id, s.points_balance,
                        COALESCE(cb.is_active AND (cb.expires_at IS NULL OR cb.expires_at > NOW()), false) AS bundle
                 FROM students s LEFT JOIN core_bundle_status cb ON cb.student_id = s.id
                 WHERE s.id = $1 AND s.is_active = true
                 FOR UPDATE OF s`,
                [req.student.id]
            )).rows[0];
            if (!student) throw new Refused('Student not found');
            const result = await work(client, student);
            await client.query('COMMIT');
            res.json(result);
        } catch (error) {
            await client.query('ROLLBACK');
            if (error instanceof Refused) return res.status(400).json({ error: error.message });
            console.error('Study plan error:', error.message);
            res.status(500).json({ error: 'Error handling study plan' });
        } finally {
            client.release();
        }
    }

    async function charge(client, student, amount, source, note) {
        const taken = Math.min(amount, student.points_balance);
        if (taken <= 0) return;
        student.points_balance -= taken;
        await client.query('UPDATE students SET points_balance = $1 WHERE id = $2',
            [student.points_balance, student.id]);
        await client.query(
            'INSERT INTO points_ledger (student_id, delta, source, note) VALUES ($1, $2, $3, $4)',
            [student.id, -taken, source, note]);
    }

    const plansOf = async (client, studentId) => (await client.query(
        'SELECT id, plan_data FROM study_plans WHERE student_id = $1 AND plan_data IS NOT NULL ORDER BY id',
        [studentId])).rows;

    router.get('/', authenticateStudent, (req, res) => withStudent(req, res, async (client, student) => {
        const rows = await plansOf(client, student.id);
        return {
            plans: rows.map(forBrowser),
            pointsBalance: student.points_balance,
            coreBundleActive: student.bundle,
        };
    }));

    // Create. `imported: true` uploads plans saved in a browser before plans were
    // stored here: no points are charged, and only while the account has no
    // charged-for plans yet.
    router.post('/', authenticateStudent, (req, res) => withStudent(req, res, async (client, student) => {
        const { plan, imported } = req.body;
        if (!validPlan(plan)) throw new Refused('Invalid study plan');

        const existing = (await plansOf(client, student.id)).map(r => r.plan_data);
        const same = existing.find(p => p.id === plan.id);
        if (same) throw new Refused('Plan already saved');
        const importing = imported === true && existing.every(p => p.imported);

        if (plan.isPro) {
            if (!student.bundle) throw new Refused('Pro plans need an active Core Bundle');
            if (existing.some(p => p.isPro && p.subjects[0] === plan.subjects[0])) {
                throw new Refused('You already have a plan for ' + plan.subjects[0]);
            }
            if (!importing) {
                if (student.points_balance < PRO_COST) {
                    throw new Refused(`Insufficient points. Need ${PRO_COST} points to generate a Pro plan.`);
                }
                await charge(client, student, PRO_COST, 'plan_generation',
                    `Pro plan generated: ${plan.subjects.join(', ')}`);
            }
        } else {
            if (existing.some(p => !p.isPro)) throw new Refused('Free plan already used');
            if (plan.weeks !== 2 || plan.subjects.length !== 1) {
                throw new Refused('The free plan is one subject for 2 weeks');
            }
        }

        const { _server, serverId, imported: _flag, ...clean } = plan;
        const data = { ...clean, imported: importing, _server: stateOf(clean, null) };
        const row = (await client.query(
            `INSERT INTO study_plans (student_id, subjects, weeks, is_pro, plan_data)
             VALUES ($1, $2, $3, $4, $5) RETURNING id, plan_data`,
            [student.id, plan.subjects, plan.weeks, !!plan.isPro, data]
        )).rows[0];
        return { plan: forBrowser(row), pointsBalance: student.points_balance };
    }));

    // Save progress. Subject, length and Free/Pro cannot be changed.
    router.put('/:id', authenticateStudent, (req, res) => withStudent(req, res, async (client, student) => {
        const { plan } = req.body;
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || !validPlan(plan)) throw new Refused('Invalid study plan');
        const old = (await client.query(
            'SELECT plan_data FROM study_plans WHERE id = $1 AND student_id = $2 AND plan_data IS NOT NULL',
            [id, student.id])).rows[0]?.plan_data;
        if (!old) throw new Refused('Plan not found');
        if (plan.weeks !== old.weeks) throw new Refused('Plan length cannot change');

        const { _server, serverId, ...clean } = plan;
        const state = stateOf(clean, old._server);

        if (old.isPro) {
            const ticks = state.ticked.length - old._server.ticked.length;
            const quizzes = state.quizzes - old._server.quizzes;
            for (let i = 0; i < ticks; i++) {
                await charge(client, student, TICK_COST, 'session_tick', 'Session completed');
            }
            for (let i = 0; i < quizzes; i++) {
                await charge(client, student, QUIZ_COST, 'checkin_quiz', 'Check-in quiz');
            }
        }

        for (const mark of list(clean.marksHistory).slice(old._server.marks)) {
            const score = Number(mark?.score);
            if (!(score >= 0 && score <= 100)) throw new Refused('Mark must be between 0 and 100');
            await client.query('INSERT INTO marks_history (plan_id, student_id, score) VALUES ($1, $2, $3)',
                [id, student.id, score]);
        }

        const data = {
            ...clean,
            id: old.id, subjects: old.subjects, isPro: old.isPro, imported: old.imported,
            _server: state,
        };
        await client.query('UPDATE study_plans SET plan_data = $1 WHERE id = $2', [data, id]);
        return { pointsBalance: student.points_balance };
    }));

    return router;
};
