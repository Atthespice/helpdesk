-- Up Migration

-- Captured directly from web/chat submissions (and eventually email) so a ticket has a way
-- to identify/contact its submitter before Phase 5's SIS lookup resolves a real student_id.
ALTER TABLE tickets ADD COLUMN requester_name text;
ALTER TABLE tickets ADD COLUMN requester_email text;

-- Bearer token for anonymous chat sessions (channel = 'chat') to reconnect and append to
-- their own ticket without a real user account. Not set for other channels.
ALTER TABLE tickets ADD COLUMN chat_token text UNIQUE;

-- Down Migration

ALTER TABLE tickets DROP COLUMN chat_token;
ALTER TABLE tickets DROP COLUMN requester_email;
ALTER TABLE tickets DROP COLUMN requester_name;