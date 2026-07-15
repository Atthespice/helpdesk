-- Up Migration

GRANT SELECT, INSERT, UPDATE ON tickets TO app_role;
-- No RLS on messages/audit_log yet: they're only ever read/written in the context of a
-- ticket the caller already proved access to via the tickets policies below, so table-level
-- grants are sufficient for now. Revisit if a route ever queries them independently.
GRANT SELECT, INSERT, UPDATE ON messages TO app_role;
GRANT SELECT, INSERT ON audit_log TO app_role;

ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets FORCE ROW LEVEL SECURITY;

CREATE POLICY tickets_admin_all ON tickets
  USING (current_setting('app.role', true) = 'admin')
  WITH CHECK (current_setting('app.role', true) = 'admin');

-- Agents see tickets assigned to them plus anything still unassigned (pickup pool).
CREATE POLICY tickets_agent_select ON tickets
  FOR SELECT
  USING (
    current_setting('app.role', true) = 'agent'
    AND (assigned_agent_id IS NULL OR assigned_agent_id::text = current_setting('app.user_id', true))
  );

-- Agents can create tickets, but only unassigned or self-assigned (no assigning to others).
CREATE POLICY tickets_agent_insert ON tickets
  FOR INSERT
  WITH CHECK (
    current_setting('app.role', true) = 'agent'
    AND (assigned_agent_id IS NULL OR assigned_agent_id::text = current_setting('app.user_id', true))
  );

-- Agents can update tickets they can see, and can pick up an unassigned ticket for
-- themselves, but can't reassign to someone else.
CREATE POLICY tickets_agent_update ON tickets
  FOR UPDATE
  USING (
    current_setting('app.role', true) = 'agent'
    AND (assigned_agent_id IS NULL OR assigned_agent_id::text = current_setting('app.user_id', true))
  )
  WITH CHECK (
    current_setting('app.role', true) = 'agent'
    AND (assigned_agent_id IS NULL OR assigned_agent_id::text = current_setting('app.user_id', true))
  );

-- Down Migration

DROP POLICY IF EXISTS tickets_agent_update ON tickets;
DROP POLICY IF EXISTS tickets_agent_insert ON tickets;
DROP POLICY IF EXISTS tickets_agent_select ON tickets;
DROP POLICY IF EXISTS tickets_admin_all ON tickets;
ALTER TABLE tickets DISABLE ROW LEVEL SECURITY;
REVOKE ALL ON audit_log FROM app_role;
REVOKE ALL ON messages FROM app_role;
REVOKE ALL ON tickets FROM app_role;