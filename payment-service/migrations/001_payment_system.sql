-- =============================================================
-- LearnHub Payment System Migration
-- Run once against your PostgreSQL database
-- =============================================================

-- ── 1. Add cash_balance column to students (if not already there) ──
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS cash_balance NUMERIC(10,2) NOT NULL DEFAULT 0.00;

-- ── 2. wallet_transactions — every cash credit/debit ──────────────
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id            SERIAL PRIMARY KEY,
  student_id    INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  amount        NUMERIC(10,2) NOT NULL,          -- positive = credit, negative = debit
  balance_after NUMERIC(10,2) NOT NULL,
  type          TEXT NOT NULL,                   -- 'credit' | 'debit'
  source        TEXT NOT NULL,                   -- 'sms_payment' | 'bundle_purchase' | 'store_purchase' | 'manual'
  reference     TEXT,                            -- e.g. SMS reference string
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_student ON wallet_transactions(student_id);

-- ── 3. payment_requests — student initiates a payment intent ──────
CREATE TABLE IF NOT EXISTS payment_requests (
  id              SERIAL PRIMARY KEY,
  student_id      INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  method          TEXT NOT NULL,                 -- 'mpesa' | 'ecocash'
  payer_phone     TEXT NOT NULL,                 -- 56XXXXXX or 67XXXXXX (raw, no +266)
  amount_expected NUMERIC(10,2) NOT NULL DEFAULT 50.00,
  purpose         TEXT NOT NULL DEFAULT 'bundle',-- 'bundle' | 'wallet_topup'
  status          TEXT NOT NULL DEFAULT 'pending',-- 'pending' | 'matched' | 'expired'
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  matched_at      TIMESTAMPTZ,
  matched_sms_id  INTEGER                        -- FK filled after match
);

CREATE INDEX IF NOT EXISTS idx_pr_student   ON payment_requests(student_id);
CREATE INDEX IF NOT EXISTS idx_pr_status    ON payment_requests(status);
CREATE INDEX IF NOT EXISTS idx_pr_phone     ON payment_requests(payer_phone);

-- ── 4. sms_payments — raw parsed SMS data from the forwarding app ──
CREATE TABLE IF NOT EXISTS sms_payments (
  id            SERIAL PRIMARY KEY,
  raw_body      TEXT NOT NULL,                   -- full SMS text, for audit
  sender_phone  TEXT NOT NULL,                   -- as received, e.g. +26656123456 or 26656123456
  amount        NUMERIC(10,2),
  reference     TEXT,                            -- what the payer typed as reference
  method        TEXT,                            -- 'mpesa' | 'ecocash' | 'unknown'
  paid_at       TIMESTAMPTZ,                     -- timestamp parsed from SMS; falls back to NOW()
  received_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_processed  BOOLEAN NOT NULL DEFAULT FALSE,  -- true once matched & credited
  student_id    INTEGER REFERENCES students(id), -- filled after match
  UNIQUE(sender_phone, amount, paid_at)          -- prevent duplicate SMS ingestion
);

CREATE INDEX IF NOT EXISTS idx_sms_processed ON sms_payments(is_processed);
CREATE INDEX IF NOT EXISTS idx_sms_phone     ON sms_payments(sender_phone);

-- ── 5. Add FK from payment_requests → sms_payments ────────────────
ALTER TABLE payment_requests
  ADD CONSTRAINT fk_pr_sms
  FOREIGN KEY (matched_sms_id) REFERENCES sms_payments(id)
  DEFERRABLE INITIALLY DEFERRED;

-- ── 6. Update core_bundle_status to track expiry ──────────────────
ALTER TABLE core_bundle_status
  ADD COLUMN IF NOT EXISTS expires_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_method  TEXT,
  ADD COLUMN IF NOT EXISTS amount_paid     NUMERIC(10,2);

-- ── 7. Indexes on students for session/token refresh ──────────────
CREATE INDEX IF NOT EXISTS idx_students_username ON students(username);