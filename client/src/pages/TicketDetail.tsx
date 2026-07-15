import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import type { Message, Ticket, TicketWithMessages } from '../types'
import { PRIORITY_DOT, SlaBadge } from '../components/badges'
import { Dropdown, type DropdownOption } from '../components/Dropdown'
import { Button } from '../components/Button'

const STATUSES = ['open', 'in_progress', 'waiting_on_student', 'resolved', 'escalated'] as const
const PRIORITIES: Ticket['priority'][] = ['low', 'medium', 'high', 'urgent']

const STATUS_OPTIONS: DropdownOption<(typeof STATUSES)[number]>[] = STATUSES.map((s) => ({
  value: s,
  label: s.replace(/_/g, ' '),
}))

const PRIORITY_OPTIONS: DropdownOption<Ticket['priority']>[] = PRIORITIES.map((p) => ({
  value: p,
  label: p,
  dotClassName: PRIORITY_DOT[p],
}))

function DraftMessageItem({
  ticketId,
  message,
  onUpdated,
}: {
  ticketId: string
  message: Message
  onUpdated: (message: Message) => void
}) {
  const [text, setText] = useState(message.body)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  async function handleSend() {
    setSending(true)
    setSendError(null)
    try {
      const updated = await api<Message>(`/tickets/${ticketId}/messages/${message.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: text, send: true }),
      })
      onUpdated(updated)
    } catch {
      setSendError('Failed to send. Try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <li className="rounded-xl border border-brand-200 bg-brand-50 p-3">
      <div className="mb-1 flex justify-between text-xs text-gray-500">
        <span>ai_draft (draft)</span>
        <span>{new Date(message.created_at).toLocaleString()}</span>
      </div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        className="w-full rounded-lg border border-gray-300 p-2 text-sm"
      />
      {sendError && <p className="mt-1 text-sm text-red-600">{sendError}</p>}
      <div className="mt-2 flex justify-end">
        <Button variant="primary" size="sm" onClick={handleSend} loading={sending} disabled={!text.trim()}>
          Approve & send
        </Button>
      </div>
    </li>
  )
}

function TicketDetail() {
  const { id } = useParams()
  const [ticket, setTicket] = useState<TicketWithMessages | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [summarizing, setSummarizing] = useState(false)
  const [summarizeError, setSummarizeError] = useState<string | null>(null)
  const [drafting, setDrafting] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    api<TicketWithMessages>(`/tickets/${id}`)
      .then(setTicket)
      .catch((err) =>
        setError(
          err instanceof ApiError && err.status === 404
            ? 'Ticket not found.'
            : 'Failed to load ticket.',
        ),
      )
      .finally(() => setLoading(false))
  }, [id])

  async function handleSummarize() {
    if (!ticket) return
    setSummarizing(true)
    setSummarizeError(null)
    try {
      const updated = await api<TicketWithMessages>(`/tickets/${id}/summarize`, {
        method: 'POST',
      })
      setTicket({ ...ticket, summary: updated.summary })
    } catch (err) {
      setSummarizeError(
        err instanceof ApiError && err.status === 400
          ? 'No messages to summarize yet.'
          : 'Summary generation is currently unavailable.',
      )
    } finally {
      setSummarizing(false)
    }
  }

  async function handleGenerateDraft() {
    if (!ticket) return
    setDrafting(true)
    setDraftError(null)
    try {
      const message = await api<Message>(`/tickets/${id}/draft-reply`, { method: 'POST' })
      setTicket({ ...ticket, messages: [...ticket.messages, message] })
    } catch {
      setDraftError('Draft generation is currently unavailable.')
    } finally {
      setDrafting(false)
    }
  }

  function handleMessageUpdated(updated: Message) {
    if (!ticket) return
    setTicket({
      ...ticket,
      messages: ticket.messages.map((m) => (m.id === updated.id ? updated : m)),
    })
  }

  async function handleStatusChange(status: Ticket['status']) {
    if (!ticket) return
    try {
      const updated = await api<TicketWithMessages>(`/tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setTicket({ ...updated, messages: ticket.messages, student: ticket.student })
    } catch {
      setError('Failed to update status.')
    }
  }

  async function handlePriorityChange(priority: Ticket['priority']) {
    if (!ticket) return
    try {
      const updated = await api<TicketWithMessages>(`/tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ priority }),
      })
      setTicket({ ...updated, messages: ticket.messages, student: ticket.student })
    } catch {
      setError('Failed to update priority.')
    }
  }

  if (loading) return <p className="text-gray-500">Loading…</p>
  if (error) return <p className="text-red-600">{error}</p>
  if (!ticket) return null

  return (
    <div>
      <Link to="/" className="mb-4 inline-block text-sm text-brand-600 hover:underline">
        ← Back to tickets
      </Link>

      <h1 className="mb-2 text-2xl font-semibold">{ticket.subject}</h1>
      <div className="mb-6 flex flex-wrap items-center gap-4 text-sm text-gray-600">
        <span>Channel: {ticket.channel}</span>
        <span className="flex items-center gap-1.5">
          Priority:
          <Dropdown value={ticket.priority} options={PRIORITY_OPTIONS} onChange={handlePriorityChange} />
        </span>
        <span>Category: {ticket.category ?? '—'}</span>
        <span className="flex items-center gap-1.5">
          SLA: <SlaBadge ticket={ticket} />
        </span>
        <span className="flex items-center gap-1.5">
          Status:
          <Dropdown value={ticket.status} options={STATUS_OPTIONS} onChange={handleStatusChange} />
        </span>
      </div>

      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-sm font-medium text-gray-700">AI summary</h2>
          <Button variant="ghost" size="sm" onClick={handleSummarize} loading={summarizing}>
            {ticket.summary ? 'Regenerate' : 'Generate summary'}
          </Button>
        </div>
        {summarizeError && <p className="text-sm text-red-600">{summarizeError}</p>}
        {ticket.summary ? (
          <p className="text-sm text-gray-700">{ticket.summary}</p>
        ) : (
          !summarizeError && <p className="text-sm text-gray-500">No summary yet.</p>
        )}
      </div>

      <div className="flex flex-col gap-6 md:flex-row">
        <div className="flex-1">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-medium">Messages</h2>
            <Button variant="ghost" size="sm" onClick={handleGenerateDraft} loading={drafting}>
              Generate draft reply
            </Button>
          </div>
          {draftError && <p className="mb-2 text-sm text-red-600">{draftError}</p>}
          {ticket.messages.length === 0 && <p className="text-gray-500">No messages yet.</p>}
          <ul className="flex flex-col gap-3">
            {ticket.messages.map((message) =>
              message.is_draft ? (
                <DraftMessageItem
                  key={message.id}
                  ticketId={ticket.id}
                  message={message}
                  onUpdated={handleMessageUpdated}
                />
              ) : (
                <li key={message.id} className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
                  <div className="mb-1 flex justify-between text-xs text-gray-500">
                    <span>{message.author_type}</span>
                    <span>{new Date(message.created_at).toLocaleString()}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{message.body}</p>
                </li>
              ),
            )}
          </ul>
        </div>

        <aside className="w-full shrink-0 rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:w-64">
          <h2 className="mb-2 text-lg font-medium">Student</h2>
          {ticket.student ? (
            <dl className="flex flex-col gap-1 text-sm">
              <div>
                <dt className="text-gray-500">Name</dt>
                <dd>{ticket.student.name}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Email</dt>
                <dd>{ticket.student.email}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Program</dt>
                <dd>{ticket.student.program ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Enrollment status</dt>
                <dd>{ticket.student.enrollment_status ?? '—'}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-gray-500">
              No student on file
              {ticket.requester_email ? ` for ${ticket.requester_email}` : ''}.
            </p>
          )}
        </aside>
      </div>
    </div>
  )
}

export default TicketDetail
