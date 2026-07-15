import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import type { AppUser } from '../types'
import { Button } from '../components/Button'
import { useAuth } from '../auth/AuthContext'

type Role = AppUser['role']

const ADMIN_TIER = new Set<Role>(['admin', 'super_admin'])

function isTargetLocked(target: AppUser, currentUserId: string, currentUserRole: Role): boolean {
  if (currentUserRole === 'super_admin') return false
  if (target.id === currentUserId) return false
  return ADMIN_TIER.has(target.role)
}

interface ResetResult {
  name: string
  email: string
  temporary_password: string
}

function AdminUsers() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState<AppUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('agent')
  const [team, setTeam] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const [resettingId, setResettingId] = useState<string | null>(null)
  const [resetResult, setResetResult] = useState<ResetResult | null>(null)
  const [copied, setCopied] = useState(false)

  const isSuperAdmin = currentUser?.role === 'super_admin'
  const assignableRoles: Role[] = isSuperAdmin ? ['agent', 'admin', 'super_admin'] : ['agent']

  function load() {
    setLoading(true)
    setError(null)
    api<AppUser[]>('/users')
      .then(setUsers)
      .catch(() => setError('Failed to load users.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setCreating(true)
    setCreateError(null)
    try {
      const user = await api<AppUser>('/users', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, role, team: team || undefined }),
      })
      setUsers((prev) => [...prev, user].sort((a, b) => a.name.localeCompare(b.name)))
      setName('')
      setEmail('')
      setPassword('')
      setRole('agent')
      setTeam('')
    } catch (err) {
      setCreateError(
        err instanceof ApiError && err.status === 409
          ? 'A user with that email already exists.'
          : 'Failed to create user.',
      )
    } finally {
      setCreating(false)
    }
  }

  async function handleRoleChange(user: AppUser, newRole: Role) {
    try {
      const updated = await api<AppUser>(`/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: newRole }),
      })
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
    } catch {
      setError('Failed to update role.')
    }
  }

  async function handleToggleActive(user: AppUser) {
    try {
      const updated = await api<AppUser>(`/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !user.active }),
      })
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
    } catch {
      setError('Failed to update user.')
    }
  }

  async function handleResetPassword(user: AppUser) {
    setResettingId(user.id)
    setCopied(false)
    setError(null)
    try {
      const result = await api<ResetResult>(`/users/${user.id}/reset-password`, { method: 'POST' })
      setResetResult(result)
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? "Only a super admin can reset an admin-tier account's password."
          : 'Failed to reset password.',
      )
    } finally {
      setResettingId(null)
    }
  }

  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">Users</h1>

      {resetResult && (
        <div className="mb-6 rounded-xl border border-brand-200 bg-brand-50 p-4 shadow-sm">
          <p className="text-sm text-gray-700">
            New temporary password for <span className="font-medium">{resetResult.name}</span> (
            {resetResult.email}) — share this with them now, it won't be shown again:
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm">
              {resetResult.temporary_password}
            </code>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(resetResult.temporary_password)
                setCopied(true)
              }}
            >
              {copied ? 'Copied' : 'Copy'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setResetResult(null)}>
              Done
            </Button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="mb-6 flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-end"
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-gray-600">Name</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-1 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-gray-600">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-1 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-gray-600">Password</span>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-1 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-gray-600">Role</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            disabled={!isSuperAdmin}
            className="rounded-lg border border-gray-300 px-2 py-1 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-gray-50 disabled:text-gray-500"
          >
            {assignableRoles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-gray-600">Team</span>
          <input
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-1 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </label>
        <Button type="submit" variant="primary" size="sm" loading={creating}>
          Add user
        </Button>
        {createError && <p className="w-full text-sm text-red-600">{createError}</p>}
      </form>

      {loading && <p className="text-gray-500">Loading…</p>}
      {error && <p className="mb-4 text-red-600">{error}</p>}

      {!loading && currentUser && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-500">
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Team</th>
                <th className="px-4 py-2.5">Active</th>
                <th className="px-4 py-2.5">Password</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const locked = isTargetLocked(user, currentUser.id, currentUser.role)
                const roleOptions = assignableRoles.includes(user.role)
                  ? assignableRoles
                  : [user.role, ...assignableRoles]
                return (
                  <tr key={user.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
                    <td className="px-4 py-2.5">{user.name}</td>
                    <td className="px-4 py-2.5">{user.email}</td>
                    <td className="px-4 py-2.5">
                      <select
                        value={user.role}
                        onChange={(e) => handleRoleChange(user, e.target.value as Role)}
                        disabled={locked || !isSuperAdmin}
                        className="rounded-lg border border-gray-300 px-1.5 py-0.5 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-gray-50 disabled:text-gray-500"
                      >
                        {roleOptions.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2.5">{user.team ?? '—'}</td>
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => handleToggleActive(user)}
                        disabled={locked}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                          user.active
                            ? 'bg-green-100 text-green-700 hover:bg-green-200 focus-visible:outline-green-600'
                            : 'bg-gray-100 text-gray-500 hover:bg-gray-200 focus-visible:outline-gray-400'
                        }`}
                      >
                        {user.active ? 'Active' : 'Deactivated'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={locked}
                        loading={resettingId === user.id}
                        onClick={() => handleResetPassword(user)}
                      >
                        Reset password
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default AdminUsers
