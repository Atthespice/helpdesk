import { pool } from '../db'
import { notifySlaBreach } from './notify'

// Resolved tickets are excluded — an SLA that was met (or missed) before resolution doesn't
// newly "breach" after the fact. Only flips sla_breached once per ticket (the WHERE guard),
// so this is safe to run on any interval without re-notifying repeatedly.
export async function checkSlaBreaches(): Promise<number> {
  const result = await pool.query<{ id: string; subject: string }>(
    `UPDATE tickets
     SET sla_breached = true
     WHERE sla_due_at IS NOT NULL
       AND sla_due_at < now()
       AND sla_breached = false
       AND status != 'resolved'
     RETURNING id, subject`,
  )

  for (const row of result.rows) {
    await pool.query(`INSERT INTO audit_log (ticket_id, action) VALUES ($1, 'sla_breached')`, [
      row.id,
    ])
    await notifySlaBreach(row.id, row.subject)
  }

  return result.rowCount ?? 0
}
