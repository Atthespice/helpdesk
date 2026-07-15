-- Up Migration

-- Supabase enables RLS by default on every new table in `public`, even ones no migration
-- here ever ran ENABLE ROW LEVEL SECURITY on. messages/audit_log ended up RLS-on with zero
-- policies, i.e. default-deny for `app_role` (the table owner `postgres` is unaffected,
-- which is why this wasn't caught by the earlier owner-run migrations). Access to both is
-- still effectively gated by the tickets policies at the application layer (see
-- 1783969362695_restrict-tickets-rls.sql), so these policies just allow any authenticated
-- app request through rather than adding a second layer of row scoping.
CREATE POLICY messages_authenticated_all ON messages
  USING (current_setting('app.role', true) IN ('admin', 'agent'))
  WITH CHECK (current_setting('app.role', true) IN ('admin', 'agent'));

CREATE POLICY audit_log_authenticated_all ON audit_log
  USING (current_setting('app.role', true) IN ('admin', 'agent'))
  WITH CHECK (current_setting('app.role', true) IN ('admin', 'agent'));

-- Down Migration

DROP POLICY IF EXISTS audit_log_authenticated_all ON audit_log;
DROP POLICY IF EXISTS messages_authenticated_all ON messages;