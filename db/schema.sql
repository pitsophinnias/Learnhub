-- ============================================================
-- LearnHub student tables: RECONSTRUCTED, NOT THE ORIGINAL
--
-- The original schema is not in the repository. Table and column
-- NAMES below are the ones the code uses, unless marked.
--
-- Markers:
--   [code]   the code requires this (column, uniqueness or value)
--   [GUESS]  type, length, default, nullability or constraint
--            chosen by inference. Any line without [code] is a guess,
--            including every type, foreign key and ON DELETE rule.
--
-- Run order:
--   1. learnhubdb_recreate.sql      (tutors, admin_users, ...)
--   2. this file
--   3. payment-service/migrations/001_payment_system.sql
--        adds students.cash_balance and
--        core_bundle_status.expires_at, payment_method, amount_paid
--   4. 002_solution_requests.sql
--   5. migration_solution_chats.sql
--   6. db/002_booking_student.sql and db/003_questions.sql
-- ============================================================

BEGIN;

CREATE TABLE students (
    id              SERIAL PRIMARY KEY,                  -- [code] id
    username        VARCHAR(30)  NOT NULL UNIQUE,        -- [code] stored lowercase; [GUESS] 30 matches the form
    password_hash   VARCHAR(100) NOT NULL,               -- [code] bcrypt
    full_name       VARCHAR(120) NOT NULL,               -- [code] required on register
    grade           VARCHAR(40)  NOT NULL,               -- [code] required on register
    school          VARCHAR(150),                        -- [code] may be null
    avatar_initials VARCHAR(4),                          -- [GUESS]
    points_balance  INTEGER      NOT NULL DEFAULT 0,     -- [GUESS] starting points unknown
    free_exam_used  BOOLEAN      NOT NULL DEFAULT FALSE, -- [GUESS] default
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,  -- [code] login needs true for new rows
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()  -- [code] returned on register
);

CREATE TABLE leaderboard_entries (
    student_id   INTEGER PRIMARY KEY                     -- [code] unique (ON CONFLICT)
                 REFERENCES students(id) ON DELETE CASCADE,
    total_score  INTEGER NOT NULL DEFAULT 0,             -- [code] a default is needed
    best_score   INTEGER NOT NULL DEFAULT 0,
    games_played INTEGER NOT NULL DEFAULT 0,
    best_streak  INTEGER NOT NULL DEFAULT 0,
    last_subject VARCHAR(80),
    last_played  TIMESTAMPTZ,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE core_bundle_status (
    student_id     INTEGER PRIMARY KEY                   -- [code] unique (ON CONFLICT)
                   REFERENCES students(id) ON DELETE CASCADE,
    is_active      BOOLEAN NOT NULL DEFAULT FALSE,
    activated_at   TIMESTAMPTZ,
    points_awarded INTEGER NOT NULL DEFAULT 0            -- [GUESS]
    -- expires_at, payment_method, amount_paid come from migration 001
);

CREATE TABLE study_plans (
    id         SERIAL PRIMARY KEY,                       -- [code] id
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    subjects   TEXT[]  NOT NULL,                         -- [code] a list is inserted; [GUESS] array, not JSON
    weeks      INTEGER NOT NULL,
    is_pro     BOOLEAN NOT NULL DEFAULT FALSE,
    plan_data  JSONB,                                    -- [code] the whole plan as the page builds it
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()        -- [code] needs a default
);

CREATE TABLE study_plan_tasks (
    id           SERIAL PRIMARY KEY,                     -- [code] id
    plan_id      INTEGER NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE,
    week_index   INTEGER NOT NULL,
    day_index    INTEGER NOT NULL,
    subject      VARCHAR(80),
    task_text    TEXT NOT NULL,
    tip_text     TEXT,
    is_done      BOOLEAN NOT NULL DEFAULT FALSE,         -- [code] needs a default
    completed_at TIMESTAMPTZ
);

CREATE TABLE marks_history (
    id         SERIAL PRIMARY KEY,                       -- [GUESS] column not referenced
    plan_id    INTEGER NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    score      NUMERIC(6,2) NOT NULL,                    -- [GUESS] percentage or raw mark
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()        -- [GUESS] column not referenced
);

CREATE TABLE exam_sessions (
    id            SERIAL PRIMARY KEY,                    -- [code] id
    student_id    INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    subject       VARCHAR(80) NOT NULL,
    difficulty    VARCHAR(20) NOT NULL,                  -- basic | application | exam-style
    score         INTEGER NOT NULL,
    correct       INTEGER NOT NULL,
    total_qs      INTEGER NOT NULL DEFAULT 10,
    best_streak   INTEGER NOT NULL DEFAULT 0,
    avg_time_sec  NUMERIC(6,2),                          -- [GUESS] may be fractional
    points_earned INTEGER NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()     -- [GUESS] column not referenced
);

CREATE TABLE resource_purchases (
    id           SERIAL PRIMARY KEY,                     -- [GUESS] column not referenced
    student_id   INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    resource_id  INTEGER NOT NULL,                       -- id in the list in resources_store.js; no table
    method       VARCHAR(10) NOT NULL,                   -- points | cash
    points_spent INTEGER NOT NULL DEFAULT 0,
    cash_spent   NUMERIC(10,2) NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),     -- [GUESS] column not referenced
    UNIQUE (student_id, resource_id)                     -- [code] ON CONFLICT
);

CREATE TABLE points_ledger (
    id           SERIAL PRIMARY KEY,                     -- [GUESS] column not referenced
    student_id   INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    delta        INTEGER NOT NULL,                       -- negative = spent
    source       VARCHAR(40) NOT NULL,
    reference_id INTEGER,                                -- exam_sessions.id for exam_game; no FK
    note         TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()      -- [GUESS] column not referenced
);

-- [GUESS] indexes: not required by the code
CREATE INDEX idx_study_plans_student ON study_plans(student_id);
CREATE INDEX idx_plan_tasks_plan     ON study_plan_tasks(plan_id);
CREATE INDEX idx_exam_student        ON exam_sessions(student_id);
CREATE INDEX idx_ledger_student      ON points_ledger(student_id);

COMMIT;
