-- ============================================================
-- Migration 002: Solution Requests + Tutor Earnings System
-- Run once against learnhub_local
-- ============================================================

-- 1. solution_requests
CREATE TABLE IF NOT EXISTS solution_requests (
  id              SERIAL PRIMARY KEY,
  student_id      INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  request_type    TEXT NOT NULL,
  subject         TEXT NOT NULL,
  description     TEXT NOT NULL,
  image_paths     TEXT[],
  status          TEXT NOT NULL DEFAULT 'pending',
  fixed_price     NUMERIC(10,2),
  suggested_price NUMERIC(10,2),
  final_price     NUMERIC(10,2),
  price_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  fulfilled_by_admin_id INTEGER REFERENCES admin_users(id),
  fulfilled_at    TIMESTAMPTZ,
  solution_path   TEXT,
  solution_note   TEXT,
  is_paid         BOOLEAN NOT NULL DEFAULT FALSE,
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sr_student   ON solution_requests(student_id);
CREATE INDEX IF NOT EXISTS idx_sr_status    ON solution_requests(status);
CREATE INDEX IF NOT EXISTS idx_sr_fulfiller ON solution_requests(fulfilled_by_admin_id);

-- 2. tutor_earnings — one row per tutor/admin
CREATE TABLE IF NOT EXISTS tutor_earnings (
  id                SERIAL PRIMARY KEY,
  admin_id          INTEGER NOT NULL UNIQUE REFERENCES admin_users(id) ON DELETE CASCADE,
  available_balance NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  total_earned      NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  total_cashed_out  NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. tutor_earnings_ledger
CREATE TABLE IF NOT EXISTS tutor_earnings_ledger (
  id                  SERIAL PRIMARY KEY,
  admin_id            INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  solution_request_id INTEGER REFERENCES solution_requests(id),
  amount              NUMERIC(10,2) NOT NULL,
  balance_after       NUMERIC(10,2) NOT NULL,
  type                TEXT NOT NULL,
  note                TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tel_admin ON tutor_earnings_ledger(admin_id);

-- 4. tutor_cashouts
CREATE TABLE IF NOT EXISTS tutor_cashouts (
  id              SERIAL PRIMARY KEY,
  admin_id        INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  amount          NUMERIC(10,2) NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending',
  payment_method  TEXT,
  payment_number  TEXT,
  admin_note      TEXT,
  approved_by     INTEGER REFERENCES admin_users(id),
  approved_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tc_admin ON tutor_cashouts(admin_id);

-- 5. platform_revenue
CREATE TABLE IF NOT EXISTS platform_revenue (
  id                  SERIAL PRIMARY KEY,
  solution_request_id INTEGER REFERENCES solution_requests(id),
  amount              NUMERIC(10,2) NOT NULL,
  source              TEXT NOT NULL DEFAULT 'solution_request',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Add FK to wallet_transactions
ALTER TABLE wallet_transactions
  ADD COLUMN IF NOT EXISTS solution_request_id INTEGER REFERENCES solution_requests(id);

-- 7. Triggers
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sr_updated_at ON solution_requests;
CREATE TRIGGER trg_sr_updated_at
  BEFORE UPDATE ON solution_requests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_te_updated_at ON tutor_earnings;
CREATE TRIGGER trg_te_updated_at
  BEFORE UPDATE ON tutor_earnings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 8. Seed tutor_earnings for existing admins
INSERT INTO tutor_earnings (admin_id)
SELECT id FROM admin_users
ON CONFLICT (admin_id) DO NOTHING;