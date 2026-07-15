# Deployment

**Status: provisioned, not deployed.** This is the same "provision, don't connect" pattern used
for Gmail/SIS/Voyage (see `implementation-plan.md`, `tech-stack.md`) — real deploy artifacts
exist below, but nothing has actually been pushed to a cloud account, because this environment
has no cloud/Fly/Cloudflare credentials. Treat everything here as a starting point to run
through once real accounts exist, not as a verified-working pipeline.

## Decision: Fly.io (server) + Cloudflare Pages (client)

- **Server → Fly.io.** The API is a single long-running Bun process serving both HTTP (Express)
  and a WebSocket (`/ws/chat`) off the same `node:http` server — Fly's always-on machines (not a
  request-scoped serverless function) match that shape directly, and `fly deploy` builds from the
  Dockerfile below without extra CI.
- **Client → Cloudflare Pages.** The client is a static Vite build with no server-side
  rendering — a CDN-hosted static site is the simplest fit. `client/public/_redirects` (added in
  Phase 10.1) makes React Router's client-side routes (e.g. `/admin/dashboard` loaded directly,
  not via in-app navigation) resolve to `index.html` instead of 404ing at the CDN edge.
- Both are low-ops, generous-free-tier choices reasonable for a first deploy; revisit if the
  target institution already standardizes on AWS/Azure/GCP (see `tech-stack.md`'s Open technical
  decisions — the SIS VPN/private-link requirement in particular may force that choice later,
  since Fly/Cloudflare don't offer the kind of private network peering an on-prem SIS VPN needs).

## Server: Fly.io

Files: `server/Dockerfile`, `server/fly.toml` (both untested against a real Docker daemon or
Fly account in this environment — `docker`/`fly` are not available here).

1. `fly launch --no-deploy` from `server/` to reserve a real app name/region (replace the
   `app`/`primary_region` placeholders in `fly.toml`).
2. Set secrets — **never commit these**, set via `fly secrets set`:
   - `DATABASE_URL`, `APP_DATABASE_URL` (Supabase session-pooler connection strings — see
     `server/.env.example`)
   - `SESSION_SECRET` (generate fresh for production, don't reuse the dev value)
   - `ANTHROPIC_API_KEY`
   - `CLIENT_ORIGIN` (the deployed Cloudflare Pages URL, once known — CORS will reject the
     client otherwise)
   - Optional: `SIS_DATABASE_URL`, `VOYAGE_API_KEY`, `SLACK_WEBHOOK_URL`, `SENTRY_DSN`
3. Run migrations against the production database before first deploy:
   `bun run migrate:up` from `server/` with production `DATABASE_URL` in the environment (do
   this from a trusted machine/CI step, not baked into the image — the image only runs the app,
   not migrations, so a redeploy never accidentally re-runs schema changes).
4. `fly deploy` from `server/`.
5. Confirm `https://<app>.fly.dev/health` returns `{"status":"ok"}`.

## Client: Cloudflare Pages

1. Connect the repo (once it's a real git remote — see the note in project memory that this
   repo isn't git-initialized yet) or use `wrangler pages deploy client/dist` for a manual push.
2. Build settings: root directory `client`, build command `bun run build`, output directory
   `dist`.
3. Set the build-time env var `VITE_API_URL` to the deployed Fly.io server URL — Vite bakes
   `VITE_*` vars in at build time, so this must be set in Cloudflare Pages' project settings, not
   just locally.
4. `client/public/_redirects` ships with the build automatically; no extra config needed for the
   SPA fallback.

## Still open before a real production deploy

- **Session cookie `secure`/`sameSite`.** `server/src/index.ts` sets `secure: NODE_ENV ===
  'production'` already, but `sameSite` still relies on the browser default (see
  `implementation-plan.md` Known Issues) — needs a deliberate choice once the client and server
  are on genuinely different domains (`*.pages.dev` vs `*.fly.dev`), which production is.
- **CSRF protection** — also flagged in Known Issues, same cross-domain trigger as above.
- **SIS VPN/private link (Phase 10.2)** — blocked on choosing a real SIS vendor/target
  environment; Fly.io's outbound networking can reach a public endpoint or a WireGuard peer, but
  the actual private-link setup depends on what the SIS side offers. Not resolvable until that
  decision is made (see `tech-stack.md`'s Open technical decisions).
