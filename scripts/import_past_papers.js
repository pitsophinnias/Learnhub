// Load multiple choice past-paper questions into the `questions` table.
//
//   node scripts/import_past_papers.js            preview only, writes nothing
//   node scripts/import_past_papers.js --import   insert, all unapproved
//
// Run from the project folder. Passing the filter does NOT mean a question or
// its answer is correct: each one still needs a person to review it.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILE = path.join(__dirname, '..', 'output', 'questions_mcq.jsonl');
const NEEDS_VISUAL = /\b(Fig\.|diagram|figure|graph|table|map|photograph|insert|shown|structures?)\b/i;
const FOOTER_TEXT = /Permission to reproduce|UCLES|Cambridge Assessment|BLANK PAGE|www\./;

function rejectReason(q, seen, key) {
    const options = q.options || {};
    const values = Object.values(options).map(v => String(v).trim());
    if (!['A', 'B', 'C', 'D'].includes(q.correct_answer)) return 'no answer';
    if (Object.keys(options).sort().join('') !== 'ABCD' || values.some(v => !v) ||
        new Set(values).size < 4) return 'options missing or repeated';
    if (NEEDS_VISUAL.test(q.question_text)) return 'probably needs a visual or table';
    if (q.question_text.length < 20) return 'too short';
    if (FOOTER_TEXT.test(q.question_text + ' ' + values.join(' '))) return 'page footer text';
    if (seen.has(key)) return 'duplicate';
    return null;
}

function readQuestions() {
    const seen = new Set();
    const rejected = {};
    const passed = [];
    for (const line of fs.readFileSync(FILE, 'utf8').split('\n')) {
        if (!line.trim()) continue;
        const q = JSON.parse(line);
        const key = crypto.createHash('sha256')
            .update(JSON.stringify([q.question_text, Object.values(q.options || {})]))
            .digest('hex');
        const reason = rejectReason(q, seen, key);
        if (reason) rejected[reason] = (rejected[reason] || 0) + 1;
        else { seen.add(key); passed.push({ ...q, key }); }
    }
    return { passed, rejected };
}

async function insert(questions) {
    require('dotenv').config();
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const client = await pool.connect();
    let added = 0;
    try {
        await client.query('BEGIN');
        for (const q of questions) {
            const result = await client.query(
                `INSERT INTO questions
                    (content_hash, subject, subject_code, year, exam_session, component,
                     question_number, question_text, options, correct_answer)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
                 ON CONFLICT (content_hash) DO NOTHING`,
                [q.key, q.subject, q.subject_code, Number(q.year) || null, q.session, q.component,
                 String(q.question_number), q.question_text, q.options, q.correct_answer]
            );
            added += result.rowCount;
        }
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
    console.log(`Inserted ${added} questions, all unapproved.`);
}

const { passed, rejected } = readQuestions();
const bySubject = {};
passed.forEach(q => { bySubject[q.subject] = (bySubject[q.subject] || 0) + 1; });
console.log('Rejected:', rejected);
console.log('Would import:', passed.length, bySubject);

if (process.argv.includes('--import')) {
    insert(passed).catch(error => { console.error('Import failed:', error.message); process.exit(1); });
} else {
    console.log('Preview only. Nothing was written.');
}
