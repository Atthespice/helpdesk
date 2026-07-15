import type { Server as HttpServer, IncomingMessage } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import { pool } from '../db'

// Anonymous-student side only: authenticated by ticket id + chat_token, not a session
// cookie. Agents don't get live updates here yet — they see chat messages via the normal
// (REST, non-live) ticket detail page, same as any other channel. See implementation-plan.md
// Phase 4 for why: a generic "agent sends a message" endpoint doesn't exist until the
// draft-reply approval flow lands in Phase 7, so there's nothing agent-side to push yet.

interface ChatMessageRow {
  id: string
  author_type: string
  body: string
  created_at: string
}

const rooms = new Map<string, Set<WebSocket>>()

function joinRoom(ticketId: string, ws: WebSocket) {
  let room = rooms.get(ticketId)
  if (!room) {
    room = new Set()
    rooms.set(ticketId, room)
  }
  room.add(ws)
  ws.on('close', () => {
    room?.delete(ws)
    if (room?.size === 0) rooms.delete(ticketId)
  })
}

function broadcast(ticketId: string, payload: unknown) {
  const room = rooms.get(ticketId)
  if (!room) return
  const data = JSON.stringify(payload)
  for (const client of room) {
    if (client.readyState === client.OPEN) client.send(data)
  }
}

export function attachChatServer(httpServer: HttpServer) {
  const wss = new WebSocketServer({ noServer: true })

  httpServer.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '', 'http://localhost')
    if (url.pathname !== '/ws/chat') {
      socket.destroy()
      return
    }

    const ticketId = url.searchParams.get('ticketId')
    const token = url.searchParams.get('token')
    if (!ticketId || !token) {
      socket.destroy()
      return
    }

    pool
      .query(`SELECT id FROM tickets WHERE id = $1 AND chat_token = $2 AND channel = 'chat'`, [
        ticketId,
        token,
      ])
      .then((result) => {
        if (result.rows.length === 0) {
          socket.destroy()
          return
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req, ticketId)
        })
      })
      .catch(() => socket.destroy())
  })

  wss.on('connection', (ws: WebSocket, _req: IncomingMessage, ticketId: string) => {
    joinRoom(ticketId, ws)

    // Registered before any await below — a message sent right after connecting could
    // otherwise arrive and fire while nothing is listening yet, and be silently dropped.
    ws.on('message', async (raw) => {
      let parsed: { type?: string; body?: string }
      try {
        parsed = JSON.parse(raw.toString())
      } catch {
        return
      }
      if (parsed.type !== 'message' || typeof parsed.body !== 'string' || !parsed.body.trim()) {
        return
      }

      const result = await pool.query<ChatMessageRow>(
        `INSERT INTO messages (ticket_id, author_type, body, sent_at)
         VALUES ($1, 'student', $2, now())
         RETURNING id, author_type, body, created_at`,
        [ticketId, parsed.body.trim()],
      )
      broadcast(ticketId, { type: 'message', message: result.rows[0] })
    })

    pool
      .query<ChatMessageRow>(
        `SELECT id, author_type, body, created_at FROM messages WHERE ticket_id = $1 ORDER BY created_at ASC`,
        [ticketId],
      )
      .then((history) => {
        ws.send(JSON.stringify({ type: 'history', messages: history.rows }))
      })
  })
}
