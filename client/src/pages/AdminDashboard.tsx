import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { DashboardStats } from '../types'

function StatTile({ label, value, tone }: { label: string; value: string; tone?: 'critical' }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-gray-500">{label}</p>
      <p
        className="mt-1 text-3xl font-semibold"
        style={{ color: tone === 'critical' ? '#d03b3b' : '#0b0b0b' }}
      >
        {value}
      </p>
    </div>
  )
}

function formatResolutionTime(hours: number | null): string {
  if (hours === null) return '—'
  if (hours < 1) return `${Math.round(hours * 60)}m`
  if (hours < 48) return `${hours.toFixed(1)}h`
  return `${(hours / 24).toFixed(1)}d`
}

function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<DashboardStats>('/dashboard/stats')
      .then(setStats)
      .catch(() => setError('Failed to load dashboard stats.'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <p className="text-gray-500">Loading…</p>
  if (error) return <p className="text-red-600">{error}</p>
  if (!stats) return null

  const maxCategoryCount = Math.max(1, ...stats.volume_by_category.map((c) => c.count))

  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Dashboard</h1>

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="Open tickets" value={String(stats.open_count)} />
        <StatTile
          label="Overdue tickets"
          value={String(stats.overdue_count)}
          tone={stats.overdue_count > 0 ? 'critical' : undefined}
        />
        <StatTile
          label="Avg resolution time"
          value={formatResolutionTime(stats.avg_resolution_hours)}
        />
      </div>

      <h2 className="mb-2 text-lg font-medium">Volume by category</h2>
      {stats.volume_by_category.length === 0 ? (
        <p className="text-sm text-gray-500">No tickets yet.</p>
      ) : (
        <ul className="flex max-w-xl flex-col gap-2">
          {stats.volume_by_category.map((row) => (
            <li key={row.category} className="flex items-center gap-3">
              <span className="w-32 shrink-0 truncate text-sm text-gray-600 sm:w-40">
                {row.category}
              </span>
              <div className="h-4 flex-1 rounded-full bg-gray-100">
                <div
                  className="h-4 rounded-full"
                  style={{
                    width: `${(row.count / maxCategoryCount) * 100}%`,
                    backgroundColor: '#2a78d6',
                  }}
                />
              </div>
              <span className="w-8 shrink-0 text-right text-sm text-gray-700">{row.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default AdminDashboard
