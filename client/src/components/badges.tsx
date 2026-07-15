import type { Ticket } from '../types'
import { formatSlaCountdown, isSlaDueSoon } from '../lib/sla'

const PRIORITY_STYLES: Record<Ticket['priority'], string> = {
  low: 'bg-gray-100 text-gray-700',
  medium: 'bg-brand-100 text-brand-700',
  high: 'bg-orange-100 text-orange-700',
  urgent: 'bg-red-100 text-red-700',
}

// Same four colors as PRIORITY_STYLES above, as a solid dot instead of a background tint —
// shared with PriorityMenu's dropdown so the picker and the read-only badge always agree.
export const PRIORITY_DOT: Record<Ticket['priority'], string> = {
  low: 'bg-gray-400',
  medium: 'bg-brand-500',
  high: 'bg-orange-500',
  urgent: 'bg-red-500',
}

export function PriorityBadge({ priority }: { priority: Ticket['priority'] }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${PRIORITY_STYLES[priority]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[priority]}`} />
      {priority}
    </span>
  )
}

export function SlaBadge({
  ticket,
}: {
  ticket: Pick<Ticket, 'sla_due_at' | 'sla_breached' | 'status'>
}) {
  if (!ticket.sla_due_at) {
    return <span className="text-xs text-gray-400">No SLA</span>
  }
  if (ticket.sla_breached) {
    return (
      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
        Overdue
      </span>
    )
  }
  if (ticket.status === 'resolved') {
    return <span className="text-xs text-gray-400">Met</span>
  }

  const soon = isSlaDueSoon(ticket.sla_due_at)
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        soon ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'
      }`}
    >
      {formatSlaCountdown(ticket.sla_due_at)}
    </span>
  )
}
