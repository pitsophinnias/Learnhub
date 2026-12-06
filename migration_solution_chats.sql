-- ============================================================
-- Migration: Solution Chat
-- Run once against your PostgreSQL database.
-- ============================================================

CREATE TABLE IF NOT EXISTS solution_chats (
    id                    SERIAL PRIMARY KEY,
    solution_request_id   INTEGER NOT NULL
                              REFERENCES solution_requests(id) ON DELETE CASCADE,
    sender_role           VARCHAR(10)  NOT NULL CHECK (sender_role IN ('student', 'tutor')),
    sender_id             INTEGER      NOT NULL,   -- student.id or admin_users.id
    sender_name           VARCHAR(100) NOT NULL,
    message               TEXT         NOT NULL,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_solution_chats_request
    ON solution_chats (solution_request_id, created_at);