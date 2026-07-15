-- Up Migration

CREATE TABLE tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL CHECK (channel IN ('email', 'web', 'chat')),
  subject text NOT NULL,
  category text,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'waiting_on_student', 'resolved', 'escalated')),
  sla_due_at timestamptz,
  -- No FK yet: the `students` table doesn't exist until the Phase 5 SIS integration.
  student_id uuid,
  assigned_agent_id uuid REFERENCES users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX idx_tickets_status ON tickets (status);
CREATE INDEX idx_tickets_assigned_agent_id ON tickets (assigned_agent_id);

-- Down Migration

DROP TABLE tickets;