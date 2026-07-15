-- Up Migration

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
  author_type text NOT NULL CHECK (author_type IN ('student', 'agent', 'ai_draft')),
  body text NOT NULL,
  is_draft boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE INDEX idx_messages_ticket_id ON messages (ticket_id);

-- Down Migration

DROP TABLE messages;