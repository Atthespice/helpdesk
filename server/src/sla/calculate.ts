import type { Pool, PoolClient } from 'pg'

const DEFAULT_SLA_HOURS = 48

export async function calculateSlaDueAt(
  client: Pool | PoolClient,
  category: string | null,
  from: Date = new Date(),
): Promise<Date> {
  let hours = DEFAULT_SLA_HOURS
  if (category) {
    const result = await client.query<{ duration_hours: number }>(
      'SELECT duration_hours FROM sla_configs WHERE category = $1',
      [category],
    )
    if (result.rows[0]) hours = result.rows[0].duration_hours
  }
  return new Date(from.getTime() + hours * 60 * 60 * 1000)
}
