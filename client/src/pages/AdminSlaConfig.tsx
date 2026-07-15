import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { SlaConfig } from '../types'
import { Button } from '../components/Button'

function AdminSlaConfig() {
  const [configs, setConfigs] = useState<SlaConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    api<SlaConfig[]>('/sla-configs')
      .then((data) => {
        setConfigs(data)
        setDrafts(Object.fromEntries(data.map((c) => [c.category, String(c.duration_hours)])))
      })
      .catch(() => setError('Failed to load SLA configs.'))
      .finally(() => setLoading(false))
  }, [])

  async function handleSave(category: string) {
    const hours = Number(drafts[category])
    if (!Number.isFinite(hours) || hours <= 0) {
      setError(`Invalid duration for ${category}.`)
      return
    }
    setSaving(category)
    setError(null)
    try {
      const updated = await api<SlaConfig>(`/sla-configs/${category}`, {
        method: 'PATCH',
        body: JSON.stringify({ duration_hours: hours }),
      })
      setConfigs((prev) => prev.map((c) => (c.category === category ? updated : c)))
    } catch {
      setError(`Failed to update ${category}.`)
    } finally {
      setSaving(null)
    }
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">SLA Config</h1>
      <p className="mb-4 text-sm text-gray-500">
        Hours allowed per category before a ticket is considered overdue.
      </p>

      {loading && <p className="text-gray-500">Loading…</p>}
      {error && <p className="text-red-600">{error}</p>}

      {!loading && !error && (
        <div className="flex max-w-md flex-col gap-2">
          {configs.map((config) => (
            <div
              key={config.category}
              className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm"
            >
              <span className="text-sm capitalize">{config.category.replace(/_/g, ' ')}</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={drafts[config.category] ?? ''}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [config.category]: e.target.value }))
                  }
                  className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
                <span className="text-xs text-gray-500">hrs</span>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleSave(config.category)}
                  loading={saving === config.category}
                >
                  Save
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default AdminSlaConfig
