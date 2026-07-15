-- Up Migration

-- Cached copy of SIS student records — never authoritative, refreshed by the (not yet
-- connected, see server/src/sis/connector.ts) nightly sync job and on-demand lookups.
CREATE TABLE students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sis_id text UNIQUE,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  program text,
  enrollment_status text,
  last_synced_at timestamptz
);

CREATE INDEX idx_students_email ON students (email);

ALTER TABLE tickets ADD CONSTRAINT fk_tickets_student FOREIGN KEY (student_id) REFERENCES students (id);

-- Supabase enables RLS by default on every new `public` table with zero policies (i.e.
-- default-deny for the non-owner app_role) — see 1783969657615_fix-messages-audit-log-rls.sql
-- for where this first bit us. Students aren't ticket-scoped, so this is just "any
-- authenticated staff member can read", no per-row restriction; writes go through the
-- trusted pool (admin scripts / the sync job), not app_role, so no insert/update policy.
GRANT SELECT ON students TO app_role;

CREATE POLICY students_authenticated_select ON students
  FOR SELECT
  USING (current_setting('app.role', true) IN ('admin', 'agent'));

-- Down Migration

DROP POLICY IF EXISTS students_authenticated_select ON students;
REVOKE ALL ON students FROM app_role;
ALTER TABLE tickets DROP CONSTRAINT fk_tickets_student;
DROP TABLE students;