import { pool } from '../db'
import { embedText } from './embeddings'
import { captureException } from '../lib/error-tracking'

// Runs after a ticket transitions to 'resolved', via the trusted pool — a system follow-up
// action, same pattern as classifyAndPersist. Swallows errors (including the current known
// "no embeddings provider connected" state) so a failed embedding never fails the status
// update that triggered it.
export async function createKbEntryForTicket(ticketId: string) {
  try {
    const result = await pool.query(
      `SELECT t.subject, string_agg(m.body, E'\n\n' ORDER BY m.created_at) AS thread
       FROM tickets t
       LEFT JOIN messages m ON m.ticket_id = t.id
       WHERE t.id = $1
       GROUP BY t.id`,
      [ticketId],
    )
    const ticket = result.rows[0]
    if (!ticket) return

    const embedding = await embedText(`${ticket.subject}\n\n${ticket.thread ?? ''}`)

    await pool.query(
      `INSERT INTO kb_entries (source_ticket_id, embedding) VALUES ($1, $2::vector)`,
      [ticketId, JSON.stringify(embedding)],
    )
  } catch (err) {
    captureException(err, { operation: 'createKbEntryForTicket', ticketId })
  }
}
