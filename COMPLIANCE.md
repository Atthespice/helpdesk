# FERPA / Compliance Review — Phase 10.6

**This is an engineering review, not a legal sign-off.** It covers what the code does with
student data and flags what needs an actual compliance/legal decision — it doesn't substitute
for one. Treat the "Needs a decision" section as blocking real student data before production use.

## What's already in place

- **Passwords:** bcrypt (cost 12), never logged or returned by any API response.
- **Sessions:** httpOnly cookies, `secure` in production, server-side session store (no PII in
  the JWT-less cookie itself — just a session ID). Expired sessions are pruned automatically
  (Phase 10.3).
- **Defense-in-depth access control:** every business query goes through Postgres RLS
  (`app_role`, scoped by `app.user_id`/`app.role`) in addition to Express route middleware — a
  bug in one layer doesn't expose data past the other (see `tech-stack.md`).
- **Login brute-force protection:** rate-limited (Phase 10.4), same for public ticket
  submission endpoints.
- **Audit trail:** `audit_log` records who did what (classified/drafted/edited/sent/assigned/
  sla_breached) with timestamps — but deliberately stores only short `detail` strings (e.g. a
  category + confidence score), never full message bodies, so the audit trail itself isn't a
  second copy of student communications to secure.
- **Structured request logs (Phase 10.5) exclude request/response bodies by design** — method,
  path, status, duration, and the acting user ID only. Ticket subjects, message content, and
  login credentials never reach stdout via the request logger.
- **Data minimization on the SIS cache:** the `students` table only caches the fields the app
  actually uses (name, email, program, enrollment_status) rather than mirroring the full SIS
  record — see `tech-stack.md`'s SIS connector notes.
- **CORS locked to a single configured origin**, not wildcard.
- **Encryption at rest/in transit for the database** is handled by Supabase (managed Postgres) —
  no app-level gap here, just worth naming as satisfied by the hosting choice rather than code.
- **Chat capability tokens** (`chat_token`) are `crypto.randomBytes`-generated, not guessable
  sequential IDs, so anonymous chat access can't be enumerated.
- **Submission forms now disclose AI processing** (added in this pass) — `SubmitTicket.tsx` and
  `ChatWidget.tsx` both tell the submitter their message may be automatically categorized/
  summarized and that a human reviews every reply before it sends. This is a minimum-viable
  notice, not reviewed legal copy.

## Findings from this pass

- **Error messages can leak PII into logs.** Postgres constraint-violation errors sometimes
  embed the offending value directly (e.g. a unique-violation on `users.email` includes the
  actual email in the error text). `captureException` (Phase 10.5) logs `err.message`/`err.stack`
  verbatim, so an error touching student data could put a student's email or similar into
  stdout/Sentry. Not fixed in this pass — robustly redacting arbitrary error messages is
  error-prone (easy to miss a case, easy to over-redact and lose debuggability). The mitigation
  is access control on wherever these logs land (treat log access with the same care as DB
  access), not code-level scrubbing. Worth revisiting if/when Sentry is actually connected
  (Sentry has built-in PII-scrubbing config that's a better fit than a hand-rolled regex here).
- **No data retention/disposal policy.** `tickets`, `messages`, and `audit_log` grow forever —
  there's no purge job or TTL. FERPA doesn't mandate a specific retention period, but
  institutions typically have one (registrar/compliance-office policy), and nothing in this
  codebase enforces it. This needs a retention period decided by the institution, not invented
  by this pass.

## Needs a decision (not resolvable in code)

- **Third-party AI processing agreements.** Ticket subjects and message threads — which can
  contain FERPA-covered education record details — are sent to Anthropic's Claude API for
  classification/summarization/draft generation, and (once connected) to Voyage AI for
  embeddings. FERPA's "school official" exception requires a written agreement limiting the
  vendor's use/redisclosure of the data for this to be compliant. **Confirm the institution has
  (or will execute) a FERPA-compliant data processing agreement with Anthropic before real
  student data flows through this pipeline in production** — same question applies to Voyage AI
  once that's connected, and more loosely to Slack (SLA breach notification text includes a
  ticket subject line) and Sentry (once connected, since error context can include ticket IDs)
  if those get turned on.
- **Hosting/infra vendors** (Fly.io, Cloudflare Pages, Supabase) similarly process student data
  by hosting it — confirm each has acceptable terms (Supabase already chosen and in use; Fly/
  Cloudflare are Phase 10.1's provisioned-not-deployed choice, so this is the moment to check
  before actually deploying, not after).
- **Data retention period** (see Finding above) — needs a number from the institution, then an
  actual purge job to enforce it.
- **FERPA access-request handling.** Students have a right to inspect their own education
  records. There's no formal process for that today beyond a submitter being able to reload
  their own chat thread via `chat_token`— worth confirming with the institution whether that's
  sufficient or whether a formal request process is required.
