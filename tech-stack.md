# Tech Stack — AI-Powered Ticket Management System

## Stack

- **Frontend:** React with TypeScript (dashboards and data-heavy UIs), Tailwind CSS (styling without fighting a component library), React Router (client-side routing)
- **Backend:** Node.js with Express and TypeScript — keeps the stack in one language, simple REST API surface. Database-backed sessions for authentication (e.g. `express-session` with a Postgres-backed store such as `connect-pg-simple`), rather than stateless JWT — session data lives in Supabase Postgres, and a session cookie (httpOnly, signed) just carries the session ID.
- **Database:** PostgreSQL via Supabase — relational data (tickets, users, categories) fits naturally into tables with foreign keys and is good for the filtering/sorting queries the ticket list needs. Also hosts the KB retrieval index via the `pgvector` extension, so there's no separate vector DB to operate in v1.
- **Permission enforcement (double layer):** on each request, Express loads the session row (by session ID from the cookie), resolving the user and their `role`. Middleware checks that role against the route as the primary gate. The same role is then set as a Postgres session variable (via `set_config`) on the DB connection used for that request, so Supabase Row Level Security policies re-check admin-vs-agent access at the DB layer as a second, defense-in-depth layer — even a bug in Express middleware can't leak agent-only rows to the wrong role.
- **AI provider:** Anthropic Claude API — one model for classification/summarization (cheaper/faster model), one for draft reply generation (stronger model), swappable via config
- **Hosting:** server on Fly.io (Docker, always-on machine — matches the single long-running Bun process serving both HTTP and the chat WebSocket), client on Cloudflare Pages (static Vite build); Supabase remains the managed Postgres layer. See `DEPLOYMENT.md` — provisioned (Dockerfile, `fly.toml`, SPA redirect config) but not yet actually deployed. SIS database stays wherever it lives today, reached over VPN or private link from the Express backend — Supabase never touches SIS data directly, it only stores the cached `Student` table
- **Background jobs:** in-process `node-cron` for SLA breach checks (every 5 min, see `server/src/sla/scheduler.ts`); expired-session cleanup is handled by `connect-pg-simple`'s built-in pruning (every 15 min, see `server/src/index.ts`), not a separate job. Nightly SIS sync and KB embedding refresh remain unbuilt, blocked on the same open SIS/Voyage provisioning decisions as their respective connectors.

## Architecture overview

```
Email inbox ──┐
Web form ─────┼──> Ingestion layer ──> Ticket API ──> Postgres (tickets, messages, users, sessions)
Chat widget ──┘                            │                │
                                            │                └─> pgvector (KB embeddings from resolved tickets)
                                            ▼
                                      AI pipeline (Claude)
                                      - classify ticket
                                      - summarize thread
                                      - retrieve similar past resolutions
                                      - draft reply
                                            │
                                            ▼
                                      Agent reviews draft in UI ──> sends reply ──> back out via original channel

SIS database (existing, external) <──── read-only connector (VPN/private link) ──── Ticket API
                                                                                     (student lookup + nightly cache sync)
```

- **Ingestion layer:** one connector per channel (email via IMAP/Graph/Gmail API, web form via a POST endpoint, chat via websocket) — all three normalize into the same `Ticket`/`Message` creation path so downstream logic doesn't care which channel a ticket came from.
- **AI pipeline:** triggered on new ticket / new inbound message. Classification and summarization run first and are cheap; draft-reply generation retrieves top-k similar resolved tickets from `pgvector` (excluding any admin-flagged bad ones) and feeds them to Claude as context before producing a draft.
- **Agent review:** drafts are never auto-sent (per the draft-only decision) — they land in the ticket detail view as an editable suggestion the agent approves/edits/rejects.
- **SIS connector:** read-only, on-demand lookup by email/student ID plus a nightly sync job that caches the fields the app actually needs (name, program, enrollment status, ticket-relevant history) into a local `Student` table — the app never writes to the SIS DB, and the live network dependency is minimized by caching.

## Data model (core entities)

- **User** — id, name, email, role (`super_admin` \| `admin` \| `agent`), team, active
- **Session** — id (session token), user_id (FK), data, expires_at _(managed by the session store, e.g. `connect-pg-simple`)_
- **Student** — id, sis_id (FK into external SIS), name, email, program, enrollment_status, last_synced_at _(cached from SIS, not authoritative)_
- **Ticket** — id, channel (`email`\|`web`\|`chat`), subject, category, priority, status, sla_due_at, student_id, assigned_agent_id, created_at, resolved_at
- **Message** — id, ticket_id, author_type (`student`\|`agent`\|`ai_draft`), body, sent_at, is_draft
- **KbEntry** — id, source_ticket_id, embedding (pgvector), excluded_by_admin (bool), excluded_reason
- **AuditLog** — id, ticket_id, actor_id, action (`classified`\|`drafted`\|`edited`\|`sent`\|`assigned`\|`sla_breached`), detail, created_at

## Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ SESSION : "has"
    USER ||--o{ TICKET : "assigned to"
    STUDENT ||--o{ TICKET : "submitted by"
    TICKET ||--o{ MESSAGE : "contains"
    TICKET ||--o| KB_ENTRY : "becomes (if resolved & not excluded)"
    TICKET ||--o{ AUDIT_LOG : "has"
    USER ||--o{ AUDIT_LOG : "performed by"

    USER {
        uuid id PK
        text name
        text email
        text role "super_admin | admin | agent"
        text team
        boolean active
    }

    SESSION {
        text id PK "session token"
        uuid user_id FK
        jsonb data
        timestamptz expires_at
    }

    STUDENT {
        uuid id PK
        text sis_id "FK reference into external SIS DB"
        text name
        text email
        text program
        text enrollment_status
        timestamptz last_synced_at "cached from SIS, not authoritative"
    }

    TICKET {
        uuid id PK
        text channel "email | web | chat"
        text subject
        text category
        text priority
        text status
        timestamptz sla_due_at
        uuid student_id FK
        uuid assigned_agent_id FK
        timestamptz created_at
        timestamptz resolved_at
    }

    MESSAGE {
        uuid id PK
        uuid ticket_id FK
        text author_type "student | agent | ai_draft"
        text body
        boolean is_draft
        timestamptz sent_at
    }

    KB_ENTRY {
        uuid id PK
        uuid source_ticket_id FK
        vector embedding "pgvector"
        boolean excluded_by_admin
        text excluded_reason
    }

    AUDIT_LOG {
        uuid id PK
        uuid ticket_id FK
        uuid actor_id FK
        text action "classified | drafted | edited | sent | assigned | sla_breached"
        text detail
        timestamptz created_at
    }
```

Notes on the relationships:

- A `User` has many `Session` rows over time (one per login); expired sessions are cleaned up by a background job rather than cascading deletes on logout alone.
- A `Ticket` optionally has one `KbEntry` — created only once the ticket is resolved, and only used for retrieval if `excluded_by_admin` is false.
- `AuditLog.actor_id` can reference a `User` (agent/admin action) or be null for system/AI-originated events (e.g. `classified`, `drafted`).
- `Student.sis_id` is a pointer into the external SIS database, not a foreign key Supabase can enforce — it's kept in sync by the nightly cache job, not by a DB constraint.

## Roles & permissions

Three tiers, `super_admin` a strict superset of `admin`:

- **Agent:** view/filter assigned + unassigned tickets, pick up tickets, edit/approve/send AI drafts, change status/priority.
- **Admin:** everything an agent can do, plus user management (creating/deactivating/role-managing **agent** accounts only), category/SLA configuration, and the periodic KB audit.
- **Super admin:** everything an admin can do, plus the only role that can create, modify, deactivate, or reset the password of another **admin-or-super_admin** account. A plain admin touching an admin-tier account (other than itself) gets a 403 at both the Express layer (`server/src/users/routes.ts`) and, redundantly, would be blocked by the same RLS admin policies if it somehow reached the DB layer — see below.
- **Password reset is admin-mediated, not self-service** — there's no outbound email capability yet (Gmail is provisioned-not-connected), so a locked-out user asks an admin to reset their password from the Users page (`POST /users/:id/reset-password`); the new temporary password is shown once in the response and never logged or stored in plaintext.
- Enforced twice: Express middleware loads the session (by session ID from the cookie) and checks the resolved user's `role` before allowing the route; Supabase RLS policies re-check the same `role` (set as a Postgres session variable per request) before returning rows, so a compromised or buggy API layer still can't over-fetch. `super_admin` maps to the `'admin'` RLS role string in `withAppRole()` (`server/src/db.ts`) rather than getting its own RLS policies — every existing `'admin'`-only policy already covers it, and the admin-vs-super_admin distinction is purely an Express-layer concern (who can manage whom), not a data-visibility one.

## Decisions (resolved since initial draft)

- <a id="email-connector-decision-gmail-api"></a>**Email connector: Gmail API**, not Microsoft Graph or generic IMAP. Not yet integrated — provisioned only (see `server/src/email/gmail.ts`), actual OAuth/webhook wiring happens in Phase 3. Needs: a Google Cloud project, an OAuth 2.0 client (or service account + domain-wide delegation if the inbox is Google Workspace), `gmail.readonly` + `gmail.send` scopes, and either a Pub/Sub topic/subscription for push notifications or a polling fallback.
- **SIS integration, Phase 5:** same "provision, don't connect" approach as the Gmail decision above — which SIS system, its schema, and read-access ownership are still open (see below), so only the connector is stubbed (`server/src/sis/connector.ts`). Everything that depends only on this app's own schema is real and working: the local `students` cache table, on-demand lookup by email during web/chat ticket creation, and linking `ticket.student_id`.
- **Claude models: `claude-haiku-4-5`** for classification and summarization (Phase 6 — cheap/fast, both are simple extraction/synthesis tasks); **`claude-sonnet-5`** reserved for draft reply generation (Phase 7 — stronger model for actually-generated agent-facing text). See `server/src/ai/client.ts`. Structured outputs (Zod + `output_config.format`) are used for both classification and summarization rather than freeform text parsing.
- **Embeddings provider: Voyage AI** (`voyage-3.5`, 1024 dims), Anthropic's recommended/partnered provider since the Claude Messages API has no embeddings endpoint. Same "provision, don't connect" shape as Gmail/SIS — no account/key exists yet, see `server/src/ai/embeddings.ts`. `kb_entries.embedding` is `vector(1024)` to match; the pgvector cosine-distance query (`<=>`) itself was verified independently with synthetic vectors (insert two known-near/known-far vectors + one excluded, confirm ordering and exclusion filter), so only the embedding-generation step is unverified, not the retrieval mechanism.
- **Hosting: Fly.io (server) + Cloudflare Pages (client)**, Phase 10.1 — see `DEPLOYMENT.md` for the full runbook. Same "provision, don't connect" shape once more: `server/Dockerfile` and `server/fly.toml` exist but are untested against a real Docker daemon or Fly account (neither is available in this dev environment), and nothing has been pushed to either provider.
- **Error tracking: Sentry**, Phase 10.5 — not yet connected (no account/DSN), see `server/src/lib/error-tracking.ts`. All app-level errors go through structured JSON logging (`server/src/lib/logger.ts`) regardless, so nothing is silently swallowed in the meantime.

## Open technical decisions (not yet settled)

- Whether Fly.io/Cloudflare Pages (decided above for a first deploy) remain the right choice long-term, or whether the target institution's existing AWS/Azure/GCP standardization and the SIS VPN requirement below force a different provider.
- SIS DB schema/credentials, who grants read access, and the VPN/private-link setup to reach it from the app tier (Phase 10.2) — still entirely open from the product-level gaps above; blocks both `server/src/sis/connector.ts` and any real cross-network deployment config.
- Session cookie `sameSite` and CSRF protection for genuinely cross-domain deployment (client and server now on different domains under the Fly/Cloudflare split) — see `implementation-plan.md` Known Issues and `DEPLOYMENT.md`.
- Session store specifics still unresolved: idle-timeout expiry (currently a flat 7-day `maxAge` regardless of activity — no sliding window) and there's no self-service password change yet to have an opinion about invalidation for. Role/active changes, by contrast, already take effect immediately (not a gap) — `requireAuth` re-reads `role`/`active` from the DB on every request rather than trusting anything cached in the session, confirmed live in Phase 9's deactivation test. Cleanup *scheduling* itself is resolved (Phase 10.3 — `connect-pg-simple`'s built-in pruning, explicit `pruneSessionInterval: 900` in `server/src/index.ts`).
