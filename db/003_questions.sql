-- Past-paper multiple choice questions. Nothing is shown to students until
-- approved is true.
CREATE TABLE IF NOT EXISTS questions (
    id              SERIAL PRIMARY KEY,
    content_hash    CHAR(64) NOT NULL UNIQUE,   -- stops double imports
    subject         VARCHAR(80) NOT NULL,
    subject_code    VARCHAR(10),
    year            INTEGER,
    exam_session    VARCHAR(20),
    component       VARCHAR(10),
    question_number VARCHAR(20),
    question_text   TEXT NOT NULL,
    options         JSONB NOT NULL,
    correct_answer  CHAR(1) NOT NULL CHECK (correct_answer IN ('A','B','C','D')),
    approved        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_questions_subject ON questions(subject, approved);
