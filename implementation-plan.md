# Implementation Plan — AI-Powered Ticket Management System

Tasks are scoped small and single-purpose so each one can be picked up independently with minimal context (one migration, one endpoint, one component per task). Phases are ordered so each builds on a working slice of the previous one — email-only ticket flow works end-to-end before web/chat/AI/SIS layer in.

Reference: [AI-Powered Ticket Management System.md](AI-Powered%20Ticket%20Management%20System.md) for product spec, [tech-stack.md](tech-stack.md) for architecture/data model.

## Known issues (fix later)

**Triage policy:** issues found mid-phase that aren't blocking get logged here and left alone — no immediate fix — to avoid burning tokens context-switching. They get batch-triaged at the next Testing Checkpoint (every 3 phases, see below). Fix immediately, out of band, only if an issue is "major": it blocks the current task, breaks something that previously worked, or is a correctness/security/data-integrity bug. Everything else is "minor": note it here and keep moving.

- [ ] Root `dev`/`dev:server`/`dev:client` scripts in `package.json` don't work on this shell — nested `bun run` swallows the script name and dumps `bun run` help instead of starting the app. Workaround: run `bun run dev` directly inside `client/` and `server/` instead of from the root. Needs investigation (likely a `bun --filter`/`--cwd` + nested `run` quoting issue) and a fix so a single root `bun run dev` starts both.
- [ ] No CSRF protection on session-cookie-authenticated state-changing routes (`POST`/`PATCH`). Not exploitable in local dev (client+server are same-site on `localhost`, just different ports), but a real gap for any deployment where the client and API live on genuinely different sites.
- [ ] Session cookie has no explicit `sameSite` setting (`server/src/index.ts`) — currently relying on the browser default, which happens to work because dev client/server share the `localhost` site. Needs a deliberate `sameSite`/`secure` decision before a real cross-domain deployment (ties into the CSRF item above and Phase 10.4).
- [ ] `GET /tickets` has no pagination (`limit`/`offset` or cursor) — fine at current volume, will need it before ticket counts grow.
- [ ] Ticket `status` (`open/in_progress/waiting_on_student/resolved/escalated`) and `priority` (`low/medium/high/urgent`) value sets were decided unilaterally when writing the Phase 2 migrations, since the product spec explicitly left "Ticket lifecycle states" as an open question. Worth a deliberate confirm/revise pass rather than treating them as final.
- [ ] `tickets_agent_*` RLS policies (migration `1783969362695`) restrict agents to leaving a ticket unassigned or assigning it to themselves — they can't reassign a ticket to another agent. That's a judgment call made while implementing 2.4, not something the product spec specifies; worth confirming it matches the intended workflow before Phase 9 (admin ticket reassignment) builds on top of it.
- [ ] No server-side unit/integration tests exist (only manual curl checks) — the client now has real e2e coverage (`client/e2e`, 9 Playwright specs as of the Phase 6-8 checkpoint), but nothing exercises the server in isolation. Flagged at every checkpoint so far (Phases 0-2, 3-5, 6-8) without being addressed — still not "major" by the triage bar (nothing's broken because of it), but worth a deliberate decision rather than continuing to defer by default.
- [ ] Each Supabase-backed request (anything going through `withAppRole`) takes roughly 2s round-trip in this dev environment, found via the Playwright e2e tests timing out on their default 5s assertion window (worked around with a 15s `expect.timeout`). Likely fresh/cold connections to the `eu-west-1` pooler rather than a warmed-up pool — worth profiling and considering pool pre-warming or connection reuse tuning before this becomes user-visible latency.
- [ ] Public endpoints (`POST /tickets/web`, `POST /tickets/chat`) don't validate email format or cap message/subject length beyond Express's default 100kb body limit — a malformed or huge submission is currently accepted as-is.
- [ ] The chat widget (`client/src/pages/ChatWidget.tsx`) has no reconnect/backoff logic — if the WebSocket connection drops (server restart, network blip), it just sits on "Connecting…" with no automatic retry.
- [ ] `GET /users` and `GET /kb-entries` (added in Phase 9) have no pagination, same class of issue as the existing `GET /tickets` item above — fine at current volume.
- [ ] Re: the `tickets_agent_*` reassignment note above — Phase 9 as actually scoped (9.1-9.5: user mgmt, KB audit, SLA config, dashboard) never touched ticket reassignment, so that open question is still unresolved and now has no phase left that's a natural place to revisit it. Worth a deliberate decision during Phase 10 hardening or noting as a post-launch follow-up.
- [ ] Running the full `client/e2e` suite repeatedly in a short window can exhaust `POST /tickets/web`'s and `/tickets/chat`'s 5-per-15-min rate limits (each test creates a real ticket via the real endpoint), causing spurious e2e failures — not a product bug, the limiter is working as designed, but worth a test-only higher limit (e.g. gated on `NODE_ENV`) if it keeps being friction. Hit this twice more while adding the super_admin/password-reset features below — restarting the server clears the in-memory counter each time.
- [ ] User-management actions (role changes, password resets, activate/deactivate) aren't audit-logged — `audit_log` is ticket-scoped (`ticket_id uuid NOT NULL`), so these don't fit it without a schema change. Worth a separate `user_audit_log` table before real production use, especially now that password reset exists (`POST /users/:id/reset-password`) — right now there's no record of who reset whose password or when, beyond whatever's in the structured request logs (method/path/status only, no identifying detail about *which* user was the target beyond the URL param).
- [ ] `POST /users` and `PATCH /users/:id`'s super_admin/admin-tier hierarchy check (added alongside password reset) does a `SELECT role FROM users WHERE id = $1` before the `UPDATE` inside the same `withAppRole` transaction — two round trips instead of one. Fine at current scale; could be collapsed into a single `UPDATE ... WHERE id = $1 AND role != ALL($2)`-style guarded query if this ever becomes a hot path.
- [ ] Express has no `trust proxy` setting configured (`server/src/index.ts`), which matters now that Phase 10.1 picked Fly.io as the deploy target: behind Fly's edge proxy, `req.ip` (what `express-rate-limit` keys on for both the Phase 10.4 login and public-submission limiters) will resolve to the proxy's IP for every request unless `trust proxy` is set correctly — meaning the rate limits would apply globally across all users combined instead of per-client. Not an issue in local dev (no proxy in front), but needs fixing before the Fly.io deploy in `DEPLOYMENT.md` actually goes live.
- [ ] `ANTHROPIC_API_KEY` in `server/.env` is valid but has no credit balance — every classification/summarization call currently fails with a billing error (handled gracefully, but real AI output is unverified). Add credits at [console.anthropic.com](https://console.anthropic.com) → Plans & Billing before trusting category/summary quality.
- [ ] Classification runs synchronously (awaited) during `POST /tickets/web`/`/tickets/chat`, adding real network latency to every public ticket submission (a couple seconds even on failure, more on success) — fine for now, but worth moving to fire-and-forget or a background job if it becomes a noticeable submission delay for real users.
- [ ] No embeddings provider is connected (`VOYAGE_API_KEY` doesn't exist yet — see `server/src/ai/embeddings.ts`), so `kb_entries` never actually gets populated and draft replies never get real KB-grounded context, even once Anthropic billing is sorted. The pgvector retrieval query itself is verified correct (synthetic vectors); only the embedding-generation step is missing.
- [ ] The SLA breach cron (`server/src/sla/scheduler.ts`) runs in-process via `node-cron` tied to the single Express server — fine for one instance, but has no distributed lock, so running multiple server instances (real horizontal scaling) would double-check/double-notify. Also means the schedule resets on every server restart (frequent in this dev environment), which is harmless here but worth knowing before deploying multi-instance.
- [ ] SLA recalculation on category change (`calculateSlaDueAt`, `server/src/tickets/routes.ts` PATCH handler) measures the new duration from the moment of the category correction, not from the ticket's original creation time — so correcting a stale/wrong AI-assigned category effectively restarts the SLA clock rather than backdating it. Verified working as designed, but it's a judgment call (like the status/priority enum choices) worth explicit product confirmation.

## Phase 0 — Scaffolding

- [x] 0.1 Init repo structure: `client/` (React) and `server/` (Express) workspaces
- [x] 0.2 Server: Express + TypeScript skeleton with a `/health` endpoint
- [x] 0.3 Client: React + TypeScript + Tailwind + React Router skeleton (blank home route)
- [x] 0.4 Provision Supabase project; store connection string in server `.env`
- [x] 0.5 Set up migration tooling (e.g. `node-pg-migrate`) pointed at Supabase Postgres
- [x] 0.6 oxlint (client + server) + Prettier config, shared at the repo root
- [x] 0.7 `.env.example` documenting all required env vars

## Phase 1 — Auth & Users

- [x] 1.1 Migration: `users` table (id, name, email, password_hash, role, team, active)
- [x] 1.2 Wire `express-session` + `connect-pg-simple` (session store in Supabase Postgres)
- [x] 1.3 Seed script: create first admin user
- [x] 1.4 `POST /auth/login` — verify password, create session
- [x] 1.5 `POST /auth/logout` — destroy session
- [x] 1.6 Auth middleware: load session, attach `req.user`, reject if unauthenticated
- [x] 1.7 Role middleware: `requireRole('admin' | 'agent')`
- [x] 1.8 Enable RLS on `users` table; policy: admin full access, agent read-only self+roster
- [x] 1.9 Client: login page + auth context/hook
- [x] 1.10 Client: protected route wrapper (redirect to login if no session)

## Phase 2 — Core Ticket & Message Model

- [x] 2.1 Migration: `tickets` table (channel, subject, category, priority, status, sla_due_at, student_id, assigned_agent_id, timestamps)
- [x] 2.2 Migration: `messages` table (ticket_id, author_type, body, is_draft, sent_at)
- [x] 2.3 Migration: `audit_log` table (ticket_id, actor_id, action, detail, created_at)
- [x] 2.4 RLS policies: agents see assigned + unassigned tickets, admins see all
- [x] 2.5 `POST /tickets` — manual create (used for testing before channels exist)
- [x] 2.6 `GET /tickets` — list with filter (status/priority/category) + sort query params
- [x] 2.7 `GET /tickets/:id` — detail including message thread
- [x] 2.8 `PATCH /tickets/:id` — update status/priority/assignment, write audit_log row
- [x] 2.9 Client: ticket list page (table, filter/sort controls)
- [x] 2.10 Client: ticket detail page (message thread view)

## Testing Checkpoint — Phases 0-2

Ran 2026-07-13 covering **Phases 0, 1, 2, and 4** (not the originally planned 0-2) — Phase 3 was deferred to a later checkpoint since it's on hold pending real Gmail credentials, and Phase 4 was pulled forward in its place.

- [x] Run the full `client/e2e` Playwright suite; fix any failures — found and fixed a real bug: `POST /tickets/web` and `POST /tickets/chat` shared one `express-rate-limit` instance, so they drained a single combined quota instead of each getting their own 5/15min budget. Now 6/6 specs pass.
- [x] Manually exercise every feature added in Phases 0-2 (+4) in a real browser — covered by the Playwright suite (login, ticket CRUD/list/detail, web form, chat round-trip, session-expiry redirect) plus direct WebSocket/curl testing for the chat protocol and rate limiting specifically.
- [x] Triage the accumulated "Known issues" list above: fixed the session-expiry UX gap (client now redirects to `/login` on a mid-session 401 instead of showing a generic error, verified with a new e2e test); everything else confirmed still safe to leave as minor, with two new minor items logged (public endpoint input validation, chat widget reconnect/backoff).
- [x] Update `implementation-plan.md` and project memory to reflect current state before continuing

## Phase 3 — Email Ingestion Channel

Provider decided: **Gmail API** (not Microsoft Graph or generic IMAP) — see [tech-stack.md](tech-stack.md#email-connector-decision-gmail-api) and the placeholder in `server/src/email/gmail.ts`. Not yet integrated; this phase is where it gets built out.

**On hold** as of 2026-07-13 — needs a real Google Cloud project/OAuth client, which doesn't exist yet. Skipped ahead to Phase 4 in the meantime; come back once Gmail credentials are set up.

- [ ] 3.1 Pick + configure email protocol (Gmail API / Microsoft Graph / IMAP) credentials
- [ ] 3.2 Email listener (poll or webhook) pulling new inbound messages
- [ ] 3.3 Parse inbound email → create/append `Ticket` + `Message`, matching replies to existing tickets by thread/message-id
- [ ] 3.4 Outbound send: agent-approved reply goes back out over email
- [ ] 3.5 Error handling + retry + logging for ingestion failures

## Phase 4 — Web Form & Chat Channels

Chat transport: **raw WebSocket server** (`ws`, mounted on the existing Express HTTP server, path `/ws/chat`), not Supabase Realtime — Realtime's authorization model is built around Supabase Auth JWTs, which this project doesn't use (it has its own session-cookie/RLS scheme, see tech-stack.md). Anonymous chat sessions authenticate with a per-ticket bearer token (`chat_token`) instead; agents don't get live updates yet (see note on 4.5 below).

- [x] 4.1 `POST /tickets/web` — public, rate-limited web form submission endpoint
- [x] 4.2 Client: public web ticket submission form
- [x] 4.3 Chat transport setup (websocket server or Supabase Realtime channel)
- [x] 4.4 Client: minimal chat widget creating/appending to a ticket
- [x] 4.5 Verify web + chat normalize into the same `Ticket`/`Message` creation path (email deferred — Phase 3 is on hold). Note: agents can only read/reply to chat messages via the normal (non-live) ticket detail page — there's no generic "agent sends a message" endpoint yet; that arrives with the draft-reply approval flow in Phase 7.

## Phase 5 — SIS Integration

Same shape as Phase 3's Gmail decision: which SIS system, its schema, and who grants read access are still open per the product spec's "SIS database specifics" gap — no real external connection exists. Built everything that only depends on our own schema (students table, on-demand lookup against the local cache, linking, the client panel); provisioned/stubbed only the piece that needs a live SIS connection (the connector + nightly sync) — see `server/src/sis/connector.ts`.

- [x] 5.1 Migration: `students` table (sis_id, name, email, program, enrollment_status, last_synced_at)
- [x] 5.2 Read-only SIS DB connector (separate credentials/connection pool, VPN/private link) — provisioned only, not connected; see `server/src/sis/connector.ts`
- [x] 5.3 On-demand student lookup by email during ticket creation — implemented against the local `students` cache (`server/src/students/lookup.ts`), wired into `POST /tickets/web` and `POST /tickets/chat`
- [ ] 5.4 Nightly cron sync job refreshing cached student fields — on hold with 5.2 (needs the real SIS connector); no scheduler wired up either
- [x] 5.5 Link `ticket.student_id` via lookup on ticket creation
- [x] 5.6 Client: student context panel on ticket detail page

## Testing Checkpoint — Phases 3-5

Ran 2026-07-13. Phase 3 (email) is still on hold, so only web/chat + SIS lookup were exercisable — email verification remains deferred to whenever Phase 3 actually gets built.

- [x] Run the full `client/e2e` Playwright suite; fix any failures — 7/7 passed clean, no fixes needed this time
- [x] Manually exercise every feature added in Phases 3-5 (web + chat channels, SIS lookup) in a real browser — covered by the e2e suite itself (`public-channels.spec.ts`, `student-panel.spec.ts`)
- [x] Triage the accumulated "Known issues" list above: fix anything major now; re-confirm the rest are still safe to leave as minor — nothing rose to "major" this round; all items reviewed and confirmed still correctly deferred (CSRF/`sameSite` properly wait for Phase 10; enum/RLS-reassignment items need product input, not code)
- [x] Update `implementation-plan.md` and project memory to reflect current state before continuing

## Phase 6 — AI Pipeline: Classification & Summarization

Models decided (see tech-stack.md): `claude-haiku-4-5` for both classification and summarization; `claude-sonnet-5` reserved for Phase 7 draft generation. **Not yet verified against a real successful response** — the `ANTHROPIC_API_KEY` in `server/.env` is valid but the account has no credit balance (billing, not auth). Everything except actual AI output quality is verified: request formation, structured-output parsing, graceful degradation (ticket creation and the summarize endpoint both handle an AI failure cleanly — 502 from `/summarize`, silently-skipped category from ticket creation), RLS-scoped access, and the audit trail.

- [x] 6.1 Claude API client wrapper (server-side, model configurable per task)
- [x] 6.2 `classifyTicket()` — returns category + confidence
- [x] 6.3 Trigger classification on new ticket creation, persist category
- [x] 6.4 `summarizeThread()` — returns thread summary
- [x] 6.5 Client: show category + summary on ticket detail
- [x] 6.6 Write audit_log entries for `classified`/`summarized` events

## Phase 7 — AI Pipeline: KB Retrieval & Draft Replies

Same "provision, don't connect" shape as Gmail/SIS, one more time: Claude's Messages API has no embeddings endpoint, so KB retrieval needs a separate provider. Decided on **Voyage AI** (Anthropic's recommended/partnered embeddings provider, model `voyage-3.5` at 1024 dims) — not connected, no `VOYAGE_API_KEY` exists yet, see `server/src/ai/embeddings.ts`. Everything downstream of "given an embedding" is real: the `kb_entries` schema + pgvector query (verified with synthetic vectors — see tech-stack.md), the exclude endpoint, draft generation (blocked by the same Anthropic billing gap as Phase 6, not a new issue), and the full edit/approve/send flow (verified live end-to-end via curl with a seeded draft message).

- [x] 7.1 Migration: `kb_entries` table (source_ticket_id, embedding vector, excluded_by_admin, excluded_reason)
- [x] 7.2 Job: on ticket resolved, generate embedding + insert `KbEntry` — degrades gracefully (no embeddings provider connected, same as above)
- [x] 7.3 `PATCH /kb-entries/:id/exclude` — admin marks entry excluded + reason
- [x] 7.4 `retrieveSimilar(ticketId, k)` — top-k KB entries via pgvector, excluding flagged ones
- [x] 7.5 `generateDraftReply()` — Claude call using retrieved entries as context
- [x] 7.6 `POST /tickets/:id/draft-reply` — trigger draft generation, store as draft `Message`
- [x] 7.7 Client: draft reply panel (editable, approve/send button)
- [x] 7.8 Write audit_log entries for `drafted`/`edited`/`sent` events

## Phase 8 — Priority & SLA

No external service dependency this time — fully live-tested, unlike Phases 6-7. `sla_configs` seeded with defaults per Phase 6's category taxonomy (`account_access` 4h, `billing`/`enrollment`/`academic` 24h, `technical_issue` 8h, `financial_aid`/`other` 48h; unclassified tickets fall back to 48h). Admin management of these durations is explicitly Phase 9 scope (9.4) — this phase only reads them.

- [x] 8.1 Migration: category→SLA duration config table
- [x] 8.2 SLA calculation: set `sla_due_at` on ticket creation/category change — verified live (exact hour-precision match against config on create, recalculated correctly on category PATCH)
- [x] 8.3 Cron job: scan overdue tickets, mark breached, write audit_log — runs every 5 min (`node-cron`); verified directly (forced a past-due ticket, confirmed single breach flag + single audit row + no re-flagging on a second run)
- [x] 8.4 Client: priority badge + SLA countdown/overdue indicator on list & detail
- [x] 8.5 Minimal notification on SLA breach (email or Slack webhook) — Slack incoming webhook, fully functional (not a "provision, don't connect" stub — no OAuth needed), no-ops gracefully with a log line when `SLACK_WEBHOOK_URL` is unset (as it is now)

## Testing Checkpoint — Phases 6-8

Ran 2026-07-14. Unlike the previous two checkpoints, this cycle shipped with no bugs caught during testing — Phase 6 and 7's gaps were all caught and fixed _during_ their own implementation, and Phase 8 needed no external service so was fully live-verified throughout.

- [x] Run the full `client/e2e` Playwright suite; fix any failures — 9/9 passed clean
- [x] Manually exercise every feature added in Phases 6-8 in a real browser — covered by the e2e suite (classification/summary UI, draft reply panel + error path, priority/SLA badges) plus extensive live curl/script verification of everything the e2e suite can't reach (RLS enforcement, audit trails, pgvector query correctness, cron breach-detection mechanics)
- [x] Triage the accumulated "Known issues" list above: fix anything major now; re-confirm the rest are still safe to leave as minor — nothing rose to "major"; two new minor items logged (cron has no distributed lock; SLA recalc-on-category-change measures from correction time, not creation time)
- [x] Update `implementation-plan.md` and project memory to reflect current state before continuing

## Phase 9 — Admin Features & Dashboard

Done 2026-07-14. All 5 tasks shipped and fully live-tested (curl against a running server for every new endpoint, including RBAC/deactivation/duplicate-email edge cases) plus 5 new Playwright specs (`client/e2e/admin-pages.spec.ts` — nav reachability, user creation, SLA persistence, non-admin role-gate redirect, hamburger menu on a 375px viewport). Full suite: 14/14 passing, no regressions.

- [x] 9.1 `POST/PATCH /users` — admin creates/deactivates agents, assigns role (`server/src/users/routes.ts`; GET open to any authenticated staff to match the existing roster RLS policy, POST/PATCH gated `requireRole('admin')`)
- [x] 9.2 Client: admin user management page (`client/src/pages/AdminUsers.tsx`)
- [x] 9.3 Client: KB audit page (list entries, include/exclude toggle) (`client/src/pages/AdminKbAudit.tsx`; backend: `GET /kb-entries`, `PATCH /kb-entries/:id/include` added alongside the existing `/exclude` route)
- [x] 9.4 API + client: category/SLA config management (`server/src/sla/routes.ts`, `client/src/pages/AdminSlaConfig.tsx`; needed a new migration granting `app_role` UPDATE on `sla_configs` plus an admin-only RLS policy, since Phase 8 had only granted SELECT)
- [x] 9.5 Client: dashboard with aggregate stats (open/overdue counts, volume by category, avg resolution time) (`server/src/dashboard/routes.ts`, `client/src/pages/AdminDashboard.tsx`; admin-only since an agent's RLS-scoped ticket view would give misleadingly partial org-wide aggregates; colors/mark specs sourced from the `dataviz` skill's validated palette — `#2a78d6` sequential blue for the category bars, `#d03b3b` status-critical red reserved for the overdue tile)

**Unplanned addition (user request mid-phase):** responsive nav — `client/src/components/Nav.tsx` replaced the old inline header with horizontal links at `md:` and above, a hamburger-triggered dropdown below `md:` (inline SVG, no icon library added), and `ProtectedRoute` gained an optional `role` prop so `/admin/*` routes redirect non-admins to `/`. Verified live at a 375px viewport in the e2e suite.

## Phase 10 — Hardening & Deployment

Done 2026-07-14. Live-verified where the environment allows (rate limiting, session pruning, logging, lint/typecheck, full e2e suite), "provision, don't connect" where it requires external accounts this environment doesn't have (cloud deploy, SIS VPN) — same pattern as Gmail/SIS/Voyage in earlier phases. Full suite: 14/14 passing, no regressions.

- [x] 10.1 Finalize cloud provider + deploy scripts for app tier — decided **Fly.io (server) + Cloudflare Pages (client)**; `server/Dockerfile`, `server/fly.toml`, `client/public/_redirects` (SPA fallback), full runbook in `DEPLOYMENT.md`. Provisioned, not deployed — no Docker daemon or cloud accounts available in this environment, so the Dockerfile/fly.toml are unverified against real builds; flagged explicitly in `DEPLOYMENT.md` rather than claimed as tested.
- [x] 10.2 Configure VPN/private link to SIS DB in target environment — still genuinely blocked, same as the Phase 5 SIS connector stub: no SIS vendor/target environment has been chosen yet, so there's nothing concrete to configure. Documented in `tech-stack.md`'s Open technical decisions and `DEPLOYMENT.md`.
- [x] 10.3 Session cleanup cron (purge expired session rows) — turned out to already be handled: `connect-pg-simple` auto-prunes expired sessions (default 15 min), now set explicitly (`pruneSessionInterval: 900` in `server/src/index.ts`) rather than relying on an implicit default. Verified live by inserting a synthetic expired row and confirming the prune query removes it without touching valid sessions.
- [x] 10.4 Rate limiting on public endpoints (web form, login) — web/chat submission already had this (Phase 0-2 checkpoint); added a matching limiter to `POST /auth/login` (`server/src/lib/rate-limit.ts`'s `createLoginLimiter()`, 10 attempts/15 min/IP, successful logins don't count against it). Verified live: repeated failed logins don't block a subsequent correct login.
- [x] 10.5 Structured logging + error tracking wired up — `server/src/lib/logger.ts` (JSON-per-line to stdout) and `server/src/lib/request-logger.ts` (method/path/status/duration/userId only — deliberately never the request body, so ticket/message/credential content never lands in logs). All app-level `console.error` call sites replaced with `captureException()` (`server/src/lib/error-tracking.ts`) — decided **Sentry** as the error-tracking vendor, provisioned-not-connected (no DSN yet; falls back to the structured error log until one exists).
- [x] 10.6 FERPA/compliance review pass on data storage and logging — full findings in new `COMPLIANCE.md`. Concrete fix made in this pass: both public submission forms (`SubmitTicket.tsx`, `ChatWidget.tsx`) now disclose that messages may be AI-processed and are reviewed by a human before sending. Most significant open finding (not resolvable in code): ticket content is sent to Anthropic (and will be to Voyage AI once connected) for AI processing — needs a confirmed FERPA-compliant data processing agreement with those vendors before real student data flows through the pipeline in production. Also flagged: Postgres constraint-violation error messages can embed PII (e.g. an email in a unique-violation message) and `captureException` logs those verbatim — mitigation is log-access control, not a code-level scrub (documented, not fixed, in this pass).
- [x] 10.7 End-to-end smoke test across all 3 channels + full AI pipeline (serves as the Testing Checkpoint for Phases 9-10) — full `client/e2e` suite (14 specs) passing, `bun run lint` clean on both workspaces, `tsc` clean on both workspaces. Web and chat channels fully live-tested (already covered by e2e); email channel remains on hold per Phase 3's status, not newly broken. AI pipeline output quality remains unverified pending Anthropic account credit (same known blocker since Phase 6) — what is verified is that every AI-dependent code path fails gracefully (502s, no crashes, no partial writes) under that exact condition, live, repeatedly, across this whole project.

**All 10 phases are now done or deliberately on-hold/blocked** (Phase 3 Email on hold pending Gmail OAuth setup; Phase 10.1/10.2 provisioned-not-connected pending real cloud/SIS accounts). Remaining before a genuine production launch: resolve the "Needs a decision" items in `COMPLIANCE.md`, connect the four provisioned-but-stubbed integrations (Gmail, SIS, Voyage AI, Sentry) with real credentials, and add Anthropic account credit to verify actual AI output quality.
