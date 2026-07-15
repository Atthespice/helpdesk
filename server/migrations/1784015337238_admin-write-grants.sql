-- Up Migration

-- Phase 8 only granted SELECT on sla_configs (admin management was explicitly deferred to
-- this phase, 9.4). Adding UPDATE now that PATCH /sla-configs/:category exists.
GRANT UPDATE ON sla_configs TO app_role;

CREATE POLICY sla_configs_admin_update ON sla_configs
  FOR UPDATE
  USING (current_setting('app.role', true) = 'admin')
  WITH CHECK (current_setting('app.role', true) = 'admin');

-- Down Migration

DROP POLICY IF EXISTS sla_configs_admin_update ON sla_configs;
REVOKE UPDATE ON sla_configs FROM app_role;