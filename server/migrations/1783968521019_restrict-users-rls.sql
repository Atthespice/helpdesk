-- Up Migration

-- Restricted login role for the app's runtime queries. Deliberately not a superuser and not
-- the table owner, so it is actually subject to row-level security below (the `postgres`
-- role used for migrations/admin scripts owns the tables and bypasses RLS by default).
-- Password is set out-of-band via `bun run set-app-role-password`, not stored in this migration.
CREATE ROLE app_role LOGIN;

GRANT SELECT, INSERT, UPDATE, DELETE ON users TO app_role;

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;

-- app.role / app.user_id are set per-request (see server/src/db.ts withAppRole) via
-- transaction-scoped set_config, based on the session-authenticated user.
CREATE POLICY users_admin_all ON users
  USING (current_setting('app.role', true) = 'admin')
  WITH CHECK (current_setting('app.role', true) = 'admin');

CREATE POLICY users_agent_select ON users
  FOR SELECT
  USING (current_setting('app.role', true) = 'agent');

-- Lets a just-authenticated request resolve its own user row (role, active, etc.) before
-- app.role is known yet — needed to bootstrap the role-based policies above.
CREATE POLICY users_self_select ON users
  FOR SELECT
  USING (current_setting('app.user_id', true) = id::text);

-- Down Migration

DROP POLICY IF EXISTS users_self_select ON users;
DROP POLICY IF EXISTS users_agent_select ON users;
DROP POLICY IF EXISTS users_admin_all ON users;
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
REVOKE ALL ON users FROM app_role;
DROP ROLE IF EXISTS app_role;