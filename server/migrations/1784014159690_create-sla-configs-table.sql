-- Up Migration

CREATE TABLE sla_configs (
  category text PRIMARY KEY,
  duration_hours integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed defaults for Phase 6's classification taxonomy (server/src/ai/classify.ts
-- TICKET_CATEGORIES). No row for a ticket's category (including null, i.e. unclassified)
-- falls back to a hardcoded default — see server/src/sla/calculate.ts.
INSERT INTO sla_configs (category, duration_hours) VALUES
  ('account_access', 4),
  ('billing', 24),
  ('enrollment', 24),
  ('financial_aid', 48),
  ('technical_issue', 8),
  ('academic', 24),
  ('other', 48);

-- Admin management (PATCH-style config editing) is explicitly Phase 9 scope (9.4) — for now
-- this table is read-only via app_role, populated only by this migration's seed data.
GRANT SELECT ON sla_configs TO app_role;

CREATE POLICY sla_configs_authenticated_select ON sla_configs
  FOR SELECT
  USING (current_setting('app.role', true) IN ('admin', 'agent'));

ALTER TABLE tickets ADD COLUMN sla_breached boolean NOT NULL DEFAULT false;

-- 'category_changed' joins the existing status_changed/priority_changed pattern — needed
-- once category becomes PATCH-able (see 1784014159690's sibling change to tickets/routes.ts)
-- so an SLA recalculation has a matching audit action, same as every other field change.
ALTER TABLE audit_log DROP CONSTRAINT audit_log_action_check;
ALTER TABLE audit_log ADD CONSTRAINT audit_log_action_check CHECK (
  action IN (
    'created', 'classified', 'summarized', 'drafted', 'edited', 'sent',
    'assigned', 'unassigned', 'status_changed', 'priority_changed', 'category_changed',
    'sla_breached'
  )
);

-- Down Migration

ALTER TABLE audit_log DROP CONSTRAINT audit_log_action_check;
ALTER TABLE audit_log ADD CONSTRAINT audit_log_action_check CHECK (
  action IN (
    'created', 'classified', 'summarized', 'drafted', 'edited', 'sent',
    'assigned', 'unassigned', 'status_changed', 'priority_changed', 'sla_breached'
  )
);
ALTER TABLE tickets DROP COLUMN sla_breached;
DROP POLICY IF EXISTS sla_configs_authenticated_select ON sla_configs;
REVOKE ALL ON sla_configs FROM app_role;
DROP TABLE sla_configs;