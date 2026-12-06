-- Optional link from a booking to the student who made it.
-- Run after learnhubdb_recreate.sql and schema.sql.
ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS student_id INTEGER REFERENCES students(id) ON DELETE SET NULL;
ALTER TABLE bookings_archive
    ADD COLUMN IF NOT EXISTS student_id INTEGER REFERENCES students(id) ON DELETE SET NULL;
