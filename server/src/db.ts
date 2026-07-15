import { Pool, type PoolClient } from 'pg'

// Trusted/admin connection (owns the tables, bypasses RLS) — used for session storage,
// authentication lookups by email, and admin scripts. Never used for role-scoped business
// queries once a user is authenticated; use `withAppRole` for those instead.
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

// Restricted role, subject to RLS (see migration 1783968521019).
const appPool = new Pool({
  connectionString: process.env.APP_DATABASE_URL,
})

/**
 * Runs `fn` with `app.user_id` / `app.role` set for the duration of a single transaction
 * on a dedicated connection, so Postgres RLS policies can scope rows to the current user.
 * Transaction-scoped (SET LOCAL semantics via set_config's third arg) so the settings can't
 * leak onto a different request when the underlying connection is returned to the pool.
 */
export async function withAppRole<T>(
  context: { userId?: string; role?: string },
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await appPool.connect()
  try {
    await client.query('BEGIN')
    // super_admin maps to the 'admin' app.role string for RLS purposes — every existing
    // 'admin'-only RLS policy already covers super_admin this way, with no policy rewrites.
    // The Express-layer role hierarchy (admin vs. super_admin) lives in server/src/users/routes.ts,
    // not here.
    const rlsRole = context.role === 'super_admin' ? 'admin' : (context.role ?? '')
    await client.query('SELECT set_config($1, $2, true), set_config($3, $4, true)', [
      'app.user_id',
      context.userId ?? '',
      'app.role',
      rlsRole,
    ])
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}
