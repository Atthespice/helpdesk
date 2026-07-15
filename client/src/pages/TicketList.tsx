import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { Ticket } from '../types'
import { PriorityBadge, SlaBadge } from '../components/badges'
import { Button } from '../components/Button'

const STATUSES = ['open', 'in_progress', 'waiting_on_student', 'resolved', 'escalated'] as const
const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const
const SORT_OPTIONS = [
  { value: 'created_at', label: 'Created' },
  { value: 'updated_at', label: 'Updated' },
  { value: 'priority', label: 'Priority' },
  { value: 'status', label: 'Status' },
  { value: 'subject', label: 'Subject' },
]

function TicketList() {
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [sort, setSort] = useState('created_at')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')

  useEffect(() => {
    const params = new URLSearchParams({ sort, order })
    if (status) params.set('status', status)
    if (priority) params.set('priority', priority)

    setLoading(true)
    setError(null)
    api<Ticket[]>(`/tickets?${params}`)
      .then(setTickets)
      .catch(() => setError('Failed to load tickets.'))
      .finally(() => setLoading(false))
  }, [status, priority, sort, order])

  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Tickets</h1>

      <div className="mb-4 flex flex-wrap gap-3">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>

        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              Sort: {o.label}
            </option>
          ))}
        </select>

        <Button variant="secondary" size="sm" onClick={() => setOrder(order === 'asc' ? 'desc' : 'asc')}>
          {order === 'asc' ? '↑ Asc' : '↓ Desc'}
        </Button>
      </div>

      {loading && <p className="text-gray-500">Loading…</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!loading && !error && tickets.length === 0 && (
        <p className="text-gray-500">No tickets match these filters.</p>
      )}

      {!loading && !error && tickets.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-500">
                <th className="px-4 py-2.5">Subject</th>
                <th className="px-4 py-2.5">Channel</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Priority</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">SLA</th>
                <th className="px-4 py-2.5">Created</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-2.5">
                    <Link to={`/tickets/${ticket.id}`} className="font-medium text-brand-600 hover:underline">
                      {ticket.subject}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 capitalize">{ticket.channel}</td>
                  <td className="px-4 py-2.5">{ticket.category ?? '—'}</td>
                  <td className="px-4 py-2.5">
                    <PriorityBadge priority={ticket.priority} />
                  </td>
                  <td className="px-4 py-2.5 capitalize">{ticket.status.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-2.5">
                    <SlaBadge ticket={ticket} />
                  </td>
                  <td className="px-4 py-2.5 text-gray-500">
                    {new Date(ticket.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default TicketList
