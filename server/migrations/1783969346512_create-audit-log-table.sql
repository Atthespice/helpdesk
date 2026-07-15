-- Up Migration

CREATE TABLE audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
  -- null actor_id means a system/AI-originated event (e.g. classified, drafted).
  actor_id uuid REFERENCES users (id),
  action text NOT NULL CHECK (
    action IN (
      'created', 'classified', 'summarized', 'drafted', 'edited', 'sent',
      'assigned', 'unassigned', 'status_changed', 'priority_changed', 'sla_breached'
    )
  ),
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_log_ticket_id ON audit_log (ticket_id);

-- Down Migration

DROP TABLE audit_log;