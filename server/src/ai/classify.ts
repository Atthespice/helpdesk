import { z } from 'zod'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { anthropic, MODELS } from './client'
import { pool } from '../db'
import { calculateSlaDueAt } from '../sla/calculate'
import { captureException } from '../lib/error-tracking'

// Not exhaustive, not final — a starting taxonomy for a college helpdesk. Matches
// sla_configs' seeded rows (migration 1784014159690) — keep the two in sync.
export const TICKET_CATEGORIES = [
  'account_access',
  'billing',
  'enrollment',
  'financial_aid',
  'technical_issue',
  'academic',
  'other',
] as const

const ClassificationSchema = z.object({
  category: z.enum(TICKET_CATEGORIES),
  confidence: z.number().min(0).max(1),
})

export async function classifyTicket(
  subject: string,
  body: string,
): Promise<{ category: string; confidence: number } | null> {
  const response = await anthropic.messages.parse({
    model: MODELS.classification,
    max_tokens: 256,
    messages: [
      {
        role: 'user',
        content: `Classify this student support ticket into exactly one category.\n\nSubject: ${subject}\n\nMessage: ${body}`,
      },
    ],
    output_config: { format: zodOutputFormat(ClassificationSchema) },
  })

  return response.parsed_output
}

// Runs after ticket creation, via the trusted pool — this is a system follow-up action,
// not a role-scoped business query. Only classifies if no category was already set (so
// explicit agent-provided categories on manual creation aren't overwritten). Swallows
// errors — a failed classification (including the current known billing issue on this
// API key) should never fail the ticket creation request that triggered it.
export async function classifyAndPersist(ticketId: string, subject: string, body: string) {
  try {
    const result = await classifyTicket(subject, body)
    if (!result) return

    const slaDueAt = await calculateSlaDueAt(pool, result.category)
    await pool.query(
      `UPDATE tickets SET category = $1, sla_due_at = $2, updated_at = now() WHERE id = $3 AND category IS NULL`,
      [result.category, slaDueAt, ticketId],
    )
    await pool.query(
      `INSERT INTO audit_log (ticket_id, action, detail) VALUES ($1, 'classified', $2)`,
      [ticketId, `${result.category} (confidence: ${result.confidence.toFixed(2)})`],
    )
  } catch (err) {
    captureException(err, { operation: 'classifyAndPersist', ticketId })
  }
}
