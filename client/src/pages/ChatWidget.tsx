import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import { Button } from '../components/Button'

const STORAGE_KEY = 'helpdesk_chat_session'
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

interface ChatMessage {
  id: string
  author_type: string
  body: string
  created_at: string
}

interface ChatSession {
  ticketId: string
  chatToken: string
}

function loadSession(): ChatSession | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function ChatWidget() {
  const [session, setSession] = useState<ChatSession | null>(() => loadSession())
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [startMessage, setStartMessage] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [connected, setConnected] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    if (!session) return

    const wsUrl = `${API_URL.replace(/^http/, 'ws')}/ws/chat?ticketId=${session.ticketId}&token=${session.chatToken}`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onopen = () => setConnected(true)
    ws.onclose = () => setConnected(false)
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data)
      if (data.type === 'history') setMessages(data.messages)
      else if (data.type === 'message') setMessages((prev) => [...prev, data.message])
    }

    return () => ws.close()
  }, [session])

  async function handleStart(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setStarting(true)
    try {
      const result = await api<{ id: string; chatToken: string }>('/tickets/chat', {
        method: 'POST',
        body: JSON.stringify({ name, email, message: startMessage }),
      })
      const newSession = { ticketId: result.id, chatToken: result.chatToken }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newSession))
      setSession(newSession)
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? 'Too many chats started — please try again later.'
          : 'Something went wrong. Try again.',
      )
    } finally {
      setStarting(false)
    }
  }

  function handleSend(e: FormEvent) {
    e.preventDefault()
    if (!draft.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return
    wsRef.current.send(JSON.stringify({ type: 'message', body: draft.trim() }))
    setDraft('')
  }

  if (!session) {
    return (
      <div className="mx-auto mt-16 max-w-sm rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
        <h1 className="mb-6 text-2xl font-semibold">Start a chat</h1>
        <form onSubmit={handleStart} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Name</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">Message</span>
            <textarea
              required
              rows={3}
              value={startMessage}
              onChange={(e) => setStartMessage(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </label>
          <p className="text-xs text-gray-500">
            Your messages may be automatically categorized and summarized to help staff respond
            faster. A staff member reviews every reply before it's sent.
          </p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" variant="primary" loading={starting} className="w-full">
            Start chat
          </Button>
        </form>
      </div>
    )
  }

  return (
    <div className="mx-auto mt-8 flex h-[70vh] max-w-sm flex-col rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <h1 className="text-lg font-semibold">Chat</h1>
        <span className={`text-xs ${connected ? 'text-green-600' : 'text-gray-400'}`}>
          {connected ? 'Connected' : 'Connecting…'}
        </span>
      </div>
      <ul className="flex flex-1 flex-col gap-2 overflow-y-auto rounded-lg border border-gray-200 p-3">
        {messages.map((m) => (
          <li
            key={m.id}
            className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${
              m.author_type === 'student'
                ? 'self-end bg-brand-500 text-white'
                : 'self-start bg-gray-100 text-gray-900'
            }`}
          >
            {m.body}
          </li>
        ))}
      </ul>
      <form onSubmit={handleSend} className="mt-2 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message…"
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        />
        <Button type="submit" variant="primary">
          Send
        </Button>
      </form>
    </div>
  )
}

export default ChatWidget
