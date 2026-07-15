import { Router } from 'express'
import { withAppRole } from '../db'
import { requireAuth } from '../auth/middleware'
import { pgErrorCode } from '../lib/pg-errors'
import { classifyAndPersist } from '../ai/classify'
import { summarizeThread } from '../ai/summarize'
import { createKbEntryForTicket } from '../ai/kb-entry'
import { retrieveSimilar } from '../ai/retrieve'
import { generateDraftReply } from '../ai/draft'
import { calculateSlaDueAt } from '../sla/calculate'
import { captureException } from '../lib/error-tracking'

export const ticketsRouter = Router()

ticketsRouter.use(requireAuth)

const SORT_COLUMNS = new Set([
  'created_at',
  'updated_at',
  'priority',
  'status',
  'sla_due_at',
  'subject',
])

ticketsRouter.post('/', async (req, res) => {
  const { channel, subject, category, priority, assigned_agent_id } = req.body ?? {}

  if (typeof channel !== 'string' || typeof subject !== 'string') {
    res.status(400).json({ error: 'channel and subject are required' })
    return
  }

  try {
    const ticket = await withAppRole(
      { userId: req.user!.id, role: req.user!.role },
      async (client) => {
        const slaDueAt = category ? await calculateSlaDueAt(client, category) : null
        const result = await client.query(
          `INSERT INTO tickets (channel, subject, category, priority, assigned_agent_id, sla_due_at)
           VALUES ($1, $2, $3, COALESCE($4, 'medium'), $5, $6)
           RETURNING *`,
          [
            channel,
            subject,
            category ?? null,
            priority ?? null,
            assigned_agent_id ?? null,
            slaDueAt,
          ],
        )
        const created = result.rows[0]
        await client.query(
          `INSERT INTO audit_log (ticket_id, actor_id, action) VALUES ($1, $2, 'created')`,
          [created.id, req.user!.id],
        )
        return created
      },
    )
    if (!category) {
      await classifyAndPersist(ticket.id, subject, subject)
    }
    res.status(201).json(ticket)
  } catch (err) {
    if (pgErrorCode(err) === '42501') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    throw err
  }
})

ticketsRouter.get('/', async (req, res) => {
  const { status, priority, category, sort, order } = req.query

  const sortColumn = typeof sort === 'string' && SORT_COLUMNS.has(sort) ? sort : 'created_at'
  const sortOrder = order === 'asc' ? 'ASC' : 'DESC'

  const conditions: string[] = []
  const params: unknown[] = []
  for (const [column, value] of [
    ['status', status],
    ['priority', priority],
    ['category', category],
  ] as const) {
    if (typeof value === 'string') {
      params.push(value)
      conditions.push(`${column} = $${params.length}`)
    }
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const result = await withAppRole({ userId: req.user!.id, role: req.user!.role }, (client) =>
    client.query(`SELECT * FROM tickets ${where} ORDER BY ${sortColumn} ${sortOrder}`, params),
  )
  res.json(result.rows)
})

ticketsRouter.get('/:id', async (req, res) => {
  try {
    const result = await withAppRole(
      { userId: req.user!.id, role: req.user!.role },
      async (client) => {
        const ticketResult = await client.query('SELECT * FROM tickets WHERE id = $1', [
          req.params.id,
        ])
        const ticket = ticketResult.rows[0]
        if (!ticket) return null

        const messagesResult = await client.query(
          'SELECT * FROM messages WHERE ticket_id = $1 ORDER BY created_at ASC',
          [req.params.id],
        )

        let student = null
        if (ticket.student_id) {
          const studentResult = await client.query(
            'SELECT id, name, email, program, enrollment_status, last_synced_at FROM students WHERE id = $1',
            [ticket.student_id],
          )
          student = studentResult.rows[0] ?? null
        }

        return { ...ticket, messages: messagesResult.rows, student }
      },
    )
    if (!result) {
      res.status(404).json({ error: 'Ticket not found' })
      return
    }
    res.json(result)
  } catch (err) {
    if (pgErrorCode(err) === '22P02') {
      res.status(404).json({ error: 'Ticket not found' })
      return
    }
    throw err
  }
})

ticketsRouter.patch('/:id', async (req, res) => {
  const { status, priority, assigned_agent_id, category } = req.body ?? {}
  let justResolved = false

  try {
    const result = await withAppRole(
      { userId: req.user!.id, role: req.user!.role },
      async (client) => {
        const currentResult = await client.query('SELECT * FROM tickets WHERE id = $1', [
          req.params.id,
        ])
        const current = currentResult.rows[0]
        if (!current) return null

        const updates: string[] = []
        const params: unknown[] = []
        const auditRows: { action: string; detail: string }[] = []

        if (typeof status === 'string' && status !== current.status) {
          params.push(status)
          updates.push(`status = $${params.length}`)
          auditRows.push({ action: 'status_changed', detail: `${current.status} -> ${status}` })
          if (status === 'resolved') {
            updates.push('resolved_at = now()')
            justResolved = true
          }
        }
        if (typeof priority === 'string' && priority !== current.priority) {
          params.push(priority)
          updates.push(`priority = $${params.length}`)
          auditRows.push({
            action: 'priority_changed',
            detail: `${current.priority} -> ${priority}`,
          })
        }
        if (assigned_agent_id !== undefined && assigned_agent_id !== current.assigned_agent_id) {
          params.push(assigned_agent_id)
          updates.push(`assigned_agent_id = $${params.length}`)
          auditRows.push({
            action: assigned_agent_id ? 'assigned' : 'unassigned',
            detail: assigned_agent_id ?? '',
          })
        }
        if (typeof category === 'string' && category !== current.category) {
          params.push(category)
          updates.push(`category = $${params.length}`)
          auditRows.push({
            action: 'category_changed',
            detail: `${current.category ?? '(none)'} -> ${category}`,
          })
          const slaDueAt = await calculateSlaDueAt(client, category)
          params.push(slaDueAt)
          updates.push(`sla_due_at = $${params.length}`)
        }

        if (updates.length === 0) return current

        updates.push('updated_at = now()')
        params.push(req.params.id)
        const updateResult = await client.query(
          `UPDATE tickets SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
          params,
        )
        const updated = updateResult.rows[0]

        for (const row of auditRows) {
          await client.query(
            `INSERT INTO audit_log (ticket_id, actor_id, action, detail) VALUES ($1, $2, $3, $4)`,
            [req.params.id, req.user!.id, row.action, row.detail],
          )
        }

        return updated
      },
    )

    if (!result) {
      res.status(404).json({ error: 'Ticket not found' })
      return
    }
    if (justResolved) {
      await createKbEntryForTicket(result.id)
    }
    res.json(result)
  } catch (err) {
    const code = pgErrorCode(err)
    if (code === '42501') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (code === '22P02') {
      res.status(404).json({ error: 'Ticket not found' })
      return
    }
    throw err
  }
})

// Two short transactions bracketing the AI call, rather than one held open for its
// duration — same reasoning as classifyAndPersist not running inside the create transaction.
ticketsRouter.post('/:id/summarize', async (req, res) => {
  try {
    const messages = await withAppRole(
      { userId: req.user!.id, role: req.user!.role },
      async (client) => {
        const ticketResult = await client.query('SELECT id FROM tickets WHERE id = $1', [
          req.params.id,
        ])
        if (!ticketResult.rows[0]) return null

        const messagesResult = await client.query(
          'SELECT author_type, body FROM messages WHERE ticket_id = $1 ORDER BY created_at ASC',
          [req.params.id],
        )
        return messagesResult.rows
      },
    )

    if (!messages) {
      res.status(404).json({ error: 'Ticket not found' })
      return
    }
    if (messages.length === 0) {
      res.status(400).json({ error: 'Ticket has no messages to summarize' })
      return
    }

    let summary: string | null
    try {
      summary = await summarizeThread(messages)
    } catch (err) {
      captureException(err, { operation: 'summarizeThread', ticketId: req.params.id })
      summary = null
    }
    if (!summary) {
      res.status(502).json({ error: 'Summary generation is currently unavailable' })
      return
    }

    const updated = await withAppRole(
      { userId: req.user!.id, role: req.user!.role },
      async (client) => {
        const updateResult = await client.query(
          `UPDATE tickets SET summary = $1, updated_at = now() WHERE id = $2 RETURNING *`,
          [summary, req.params.id],
        )
        await client.query(
          `INSERT INTO audit_log (ticket_id, actor_id, action) VALUES ($1, $2, 'summarized')`,
          [req.params.id, req.user!.id],
        )
        return updateResult.rows[0]
      },
    )

    res.json(updated)
  } catch (err) {
    const code = pgErrorCode(err)
    if (code === '42501') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (code === '22P02') {
      res.status(404).json({ error: 'Ticket not found' })
      return
    }
    throw err
  }
})

// Same two-transactions-around-the-AI-call shape as /summarize above.
ticketsRouter.post('/:id/draft-reply', async (req, res) => {
  try {
    const draftInput = await withAppRole(
      { userId: req.user!.id, role: req.user!.role },
      async (client) => {
        const ticketResult = await client.query('SELECT id, subject FROM tickets WHERE id = $1', [
          req.params.id,
        ])
        const ticket = ticketResult.rows[0]
        if (!ticket) return null

        const messagesResult = await client.query(
          'SELECT author_type, body FROM messages WHERE ticket_id = $1 ORDER BY created_at ASC',
          [req.params.id],
        )

        let similar: Awaited<ReturnType<typeof retrieveSimilar>> = []
        try {
          similar = await retrieveSimilar(client, req.params.id, 3)
        } catch (err) {
          captureException(err, { operation: 'retrieveSimilar', ticketId: req.params.id })
        }

        let context: string[] = []
        if (similar.length > 0) {
          const ids = similar.map((entry) => entry.source_ticket_id)
          const contextResult = await client.query(
            `SELECT t.subject, string_agg(m.body, E'\n\n' ORDER BY m.created_at) AS thread
             FROM tickets t
             LEFT JOIN messages m ON m.ticket_id = t.id
             WHERE t.id = ANY($1::uuid[])
             GROUP BY t.id`,
            [ids],
          )
          context = contextResult.rows.map((row) => `Subject: ${row.subject}\n${row.thread ?? ''}`)
        }

        return { subject: ticket.subject, thread: messagesResult.rows, context }
      },
    )

    if (!draftInput) {
      res.status(404).json({ error: 'Ticket not found' })
      return
    }

    let draftText: string | null = null
    try {
      draftText = await generateDraftReply(draftInput)
    } catch (err) {
      captureException(err, { operation: 'generateDraftReply', ticketId: req.params.id })
    }
    if (!draftText) {
      res.status(502).json({ error: 'Draft generation is currently unavailable' })
      return
    }

    const message = await withAppRole(
      { userId: req.user!.id, role: req.user!.role },
      async (client) => {
        const messageResult = await client.query(
          `INSERT INTO messages (ticket_id, author_type, body, is_draft) VALUES ($1, 'ai_draft', $2, true) RETURNING *`,
          [req.params.id, draftText],
        )
        await client.query(
          `INSERT INTO audit_log (ticket_id, actor_id, action) VALUES ($1, $2, 'drafted')`,
          [req.params.id, req.user!.id],
        )
        return messageResult.rows[0]
      },
    )

    res.status(201).json(message)
  } catch (err) {
    const code = pgErrorCode(err)
    if (code === '42501') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (code === '22P02') {
      res.status(404).json({ error: 'Ticket not found' })
      return
    }
    throw err
  }
})

// Lets an agent edit a draft's text and/or approve+send it. Only operates on messages that
// are still drafts — once sent, a message is immutable through this endpoint.
ticketsRouter.patch('/:id/messages/:messageId', async (req, res) => {
  const { body: newBody, send } = req.body ?? {}

  try {
    const result = await withAppRole(
      { userId: req.user!.id, role: req.user!.role },
      async (client) => {
        const ticketResult = await client.query('SELECT id FROM tickets WHERE id = $1', [
          req.params.id,
        ])
        if (!ticketResult.rows[0]) return null

        const messageResult = await client.query(
          'SELECT * FROM messages WHERE id = $1 AND ticket_id = $2',
          [req.params.messageId, req.params.id],
        )
        const message = messageResult.rows[0]
        if (!message) return null
        if (!message.is_draft) return 'not-draft' as const

        const updates: string[] = []
        const params: unknown[] = []
        const auditActions: string[] = []

        if (typeof newBody === 'string' && newBody !== message.body) {
          params.push(newBody)
          updates.push(`body = $${params.length}`)
          auditActions.push('edited')
        }
        if (send === true) {
          updates.push(`is_draft = false`, `author_type = 'agent'`, `sent_at = now()`)
          auditActions.push('sent')
        }

        if (updates.length === 0) return message

        params.push(req.params.messageId)
        const updateResult = await client.query(
          `UPDATE messages SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
          params,
        )

        for (const action of auditActions) {
          await client.query(
            `INSERT INTO audit_log (ticket_id, actor_id, action) VALUES ($1, $2, $3)`,
            [req.params.id, req.user!.id, action],
          )
        }

        return updateResult.rows[0]
      },
    )

    if (result === null) {
      res.status(404).json({ error: 'Message not found' })
      return
    }
    if (result === 'not-draft') {
      res.status(400).json({ error: 'Message has already been sent' })
      return
    }
    res.json(result)
  } catch (err) {
    const code = pgErrorCode(err)
    if (code === '42501') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (code === '22P02') {
      res.status(404).json({ error: 'Message not found' })
      return
    }
    throw err
  }
})
