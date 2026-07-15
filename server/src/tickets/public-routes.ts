import { Router } from 'express'
import { randomBytes } from 'node:crypto'
import type { PoolClient } from 'pg'
import { pool } from '../db'
import { createPublicSubmissionLimiter } from '../lib/rate-limit'
import { findStudentIdByEmail } from '../students/lookup'
import { classifyAndPersist } from '../ai/classify'

export const publicTicketsRouter = Router()

async function createPublicTicket(params: {
  channel: 'web' | 'chat'
  subject: string
  name: string
  email: string
  message: string
  chatToken?: string
}) {
  const client: PoolClient = await pool.connect()
  try {
    await client.query('BEGIN')
    const studentId = await findStudentIdByEmail(client, params.email)
    const ticketResult = await client.query(
      `INSERT INTO tickets (channel, subject, requester_name, requester_email, chat_token, student_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        params.channel,
        params.subject,
        params.name,
        params.email,
        params.chatToken ?? null,
        studentId,
      ],
    )
    const ticket = ticketResult.rows[0]
    await client.query(
      `INSERT INTO messages (ticket_id, author_type, body, sent_at) VALUES ($1, 'student', $2, now())`,
      [ticket.id, params.message],
    )
    await client.query(`INSERT INTO audit_log (ticket_id, action) VALUES ($1, 'created')`, [
      ticket.id,
    ])
    await client.query('COMMIT')
    return ticket
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

publicTicketsRouter.post('/web', createPublicSubmissionLimiter(), async (req, res) => {
  const { name, email, subject, message } = req.body ?? {}
  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof subject !== 'string' ||
    typeof message !== 'string'
  ) {
    res.status(400).json({ error: 'name, email, subject, and message are required' })
    return
  }

  const ticket = await createPublicTicket({ channel: 'web', subject, name, email, message })
  await classifyAndPersist(ticket.id, subject, message)
  res.status(201).json({ id: ticket.id })
})

publicTicketsRouter.post('/chat', createPublicSubmissionLimiter(), async (req, res) => {
  const { name, email, message } = req.body ?? {}
  if (typeof name !== 'string' || typeof email !== 'string' || typeof message !== 'string') {
    res.status(400).json({ error: 'name, email, and message are required' })
    return
  }

  const chatToken = randomBytes(24).toString('base64url')
  const subject = `Chat with ${name}`
  const ticket = await createPublicTicket({
    channel: 'chat',
    subject,
    name,
    email,
    message,
    chatToken,
  })
  await classifyAndPersist(ticket.id, subject, message)
  res.status(201).json({ id: ticket.id, chatToken })
})
