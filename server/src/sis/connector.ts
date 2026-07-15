// Placeholder — not implemented. Provisioned ahead of full Phase 5 wiring because which SIS
// this actually talks to (Banner, PeopleSoft, Colleague, Ellucian, a custom DB, ...), its
// schema, and who grants read access are all still open per the product spec's "SIS database
// specifics" gap. The application-facing shape (the local `students` table, on-demand lookup
// by email, linking `ticket.student_id`) is real and working — see
// server/src/tickets/public-routes.ts — because that only depends on our own schema. Only the
// piece that needs an actual live connection is stubbed here.
//
// When this gets built out, it needs:
//   - Separate, read-only credentials for the SIS DB — SIS_DATABASE_URL is already reserved
//     in server/.env.example, kept deliberately distinct from the app's own DATABASE_URL /
//     APP_DATABASE_URL (see tech-stack.md: "Supabase never touches SIS data directly").
//   - A network path to it — VPN or private link, per tech-stack.md's architecture notes;
//     not just credentials, since the SIS DB is assumed to not be publicly reachable.
//   - A separate connection pool (its own `pg.Pool` or equivalent, since it's a different
//     database entirely, possibly not even Postgres).
//   - A field mapping from whatever the SIS actually calls things to this app's `students`
//     columns (sis_id, name, email, program, enrollment_status).

export function syncStudentsFromSis(): never {
  throw new Error('SIS sync not yet implemented — see Phase 5 in implementation-plan.md')
}
