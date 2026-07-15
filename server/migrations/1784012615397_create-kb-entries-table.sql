-- Up Migration

CREATE EXTENSION IF NOT EXISTS vector;

-- 1024 dims to match voyage-3.5's default output_dimension — see server/src/ai/embeddings.ts
-- (not yet connected; this is the decided-but-unprovisioned embeddings provider, same
-- "provision, don't connect" shape as the Gmail/SIS decisions in tech-stack.md). If the
-- eventual provider/model differs, this column's dimension has to change to match.
CREATE TABLE kb_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_ticket_id uuid NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
  embedding vector(1024) NOT NULL,
  excluded_by_admin boolean NOT NULL DEFAULT false,
  excluded_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- No vector index yet (ivfflat/hnsw need a meaningful amount of data to be worth building —
-- add one once kb_entries has real volume; a sequential scan is fine at v1 scale).

-- Supabase enables RLS by default on every new table with zero policies (see
-- 1783969657615_fix-messages-audit-log-rls.sql for where this first bit us) — app_role only
-- needs SELECT (retrieval, during an authenticated draft-reply request) and UPDATE (the
-- admin exclude endpoint); entries are inserted via the trusted pool as a system action
-- (same pattern as classifyAndPersist), so no INSERT grant here.
GRANT SELECT, UPDATE ON kb_entries TO app_role;

CREATE POLICY kb_entries_authenticated_select ON kb_entries
  FOR SELECT
  USING (current_setting('app.role', true) IN ('admin', 'agent'));

CREATE POLICY kb_entries_admin_update ON kb_entries
  FOR UPDATE
  USING (current_setting('app.role', true) = 'admin')
  WITH CHECK (current_setting('app.role', true) = 'admin');

-- Down Migration

DROP POLICY IF EXISTS kb_entries_admin_update ON kb_entries;
DROP POLICY IF EXISTS kb_entries_authenticated_select ON kb_entries;
REVOKE ALL ON kb_entries FROM app_role;
DROP TABLE kb_entries;