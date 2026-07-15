import type { PoolClient } from 'pg'
import { embedText } from './embeddings'

export interface SimilarEntry {
  id: string
  source_ticket_id: string
  distance: number
}

// Embeds the given ticket's own subject+thread as the query vector, then finds the k
// nearest non-excluded kb_entries from *other* tickets. Throws if embedText() throws
// (currently always, since no embeddings provider is connected — see embeddings.ts) —
// callers should catch this and degrade to generating a draft without KB context.
export async function retrieveSimilar(
  client: PoolClient,
  ticketId: string,
  k: number,
): Promise<SimilarEntry[]> {
  const ticketResult = await client.query(
    `SELECT t.subject, string_agg(m.body, E'\n\n' ORDER BY m.created_at) AS thread
     FROM tickets t
     LEFT JOIN messages m ON m.ticket_id = t.id
     WHERE t.id = $1
     GROUP BY t.id`,
    [ticketId],
  )
  const ticket = ticketResult.rows[0]
  if (!ticket) return []

  const queryEmbedding = await embedText(`${ticket.subject}\n\n${ticket.thread ?? ''}`)

  const result = await client.query<SimilarEntry>(
    `SELECT id, source_ticket_id, embedding <=> $1::vector AS distance
     FROM kb_entries
     WHERE excluded_by_admin = false AND source_ticket_id != $2
     ORDER BY embedding <=> $1::vector
     LIMIT $3`,
    [JSON.stringify(queryEmbedding), ticketId, k],
  )
  return result.rows
}
