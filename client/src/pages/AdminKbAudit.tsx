import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { KbEntry } from '../types'
import { Button } from '../components/Button'

function AdminKbAudit() {
  const [entries, setEntries] = useState<KbEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({})

  function load() {
    setLoading(true)
    setError(null)
    api<KbEntry[]>('/kb-entries')
      .then(setEntries)
      .catch(() => setError('Failed to load KB entries.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  async function handleExclude(entry: KbEntry) {
    const reason = reasonDrafts[entry.id]?.trim()
    if (!reason) return
    try {
      const updated = await api<KbEntry>(`/kb-entries/${entry.id}/exclude`, {
        method: 'PATCH',
        body: JSON.stringify({ reason }),
      })
      setEntries((prev) => prev.map((e) => (e.id === updated.id ? { ...e, ...updated } : e)))
    } catch {
      setError('Failed to exclude entry.')
    }
  }

  async function handleInclude(entry: KbEntry) {
    try {
      const updated = await api<KbEntry>(`/kb-entries/${entry.id}/include`, { method: 'PATCH' })
      setEntries((prev) => prev.map((e) => (e.id === updated.id ? { ...e, ...updated } : e)))
    } catch {
      setError('Failed to re-include entry.')
    }
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">KB Audit</h1>
      <p className="mb-4 text-sm text-gray-500">
        Resolved tickets used as draft-reply context. Exclude any with bad or outdated resolutions.
      </p>

      {loading && <p className="text-gray-500">Loading…</p>}
      {error && <p className="text-red-600">{error}</p>}
      {!loading && !error && entries.length === 0 && (
        <p className="text-gray-500">No KB entries yet.</p>
      )}

      <ul className="flex flex-col gap-3">
        {entries.map((entry) => (
          <li key={entry.id} className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                to={`/tickets/${entry.source_ticket_id}`}
                className="text-sm font-medium text-brand-600 hover:underline"
              >
                {entry.ticket_subject}
              </Link>
              <span className="text-xs text-gray-400">
                {new Date(entry.created_at).toLocaleString()}
              </span>
            </div>

            {entry.excluded_by_admin ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-gray-600">
                  Excluded: <span className="text-gray-800">{entry.excluded_reason}</span>
                </p>
                <Button variant="secondary" size="sm" onClick={() => handleInclude(entry)}>
                  Re-include
                </Button>
              </div>
            ) : (
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  placeholder="Reason for excluding…"
                  value={reasonDrafts[entry.id] ?? ''}
                  onChange={(e) =>
                    setReasonDrafts((prev) => ({ ...prev, [entry.id]: e.target.value }))
                  }
                  className="flex-1 rounded-lg border border-gray-300 px-2 py-1 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => handleExclude(entry)}
                  disabled={!reasonDrafts[entry.id]?.trim()}
                >
                  Exclude
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default AdminKbAudit
