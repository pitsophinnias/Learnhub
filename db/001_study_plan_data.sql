-- For databases created before study plans were stored online.
ALTER TABLE study_plans ADD COLUMN IF NOT EXISTS plan_data JSONB;
