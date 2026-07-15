import type { PoolClient } from 'pg'

// Looks up the local cached copy (populated by the not-yet-connected SIS sync, see
// server/src/sis/connector.ts) — never hits the live SIS directly. A miss just means no
// match yet, not "no such student"; the cache may simply be stale or unsynced.
export async function findStudentIdByEmail(
  client: PoolClient,
  email: string,
): Promise<string | null> {
  const result = await client.query<{ id: string }>('SELECT id FROM students WHERE email = $1', [
    email,
  ])
  return result.rows[0]?.id ?? null
}
