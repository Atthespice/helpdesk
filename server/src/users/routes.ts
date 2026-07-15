import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { withAppRole } from '../db'
import { requireAuth, requireRole, ADMIN_ROLES } from '../auth/middleware'
import { pgErrorCode } from '../lib/pg-errors'

export const usersRouter = Router()

const ROLES = ['super_admin', 'admin', 'agent'] as const
type Role = (typeof ROLES)[number]
// admin and super_admin are one tier for the purposes of who can touch whose account — only
// a super_admin may create/modify/deactivate/reset-password on an admin-or-above account, so
// a compromised or malicious plain-admin login can't lock out or demote the account above it.
const ADMIN_TIER = new Set<Role>(['admin', 'super_admin'])

function generateTempPassword(): string {
  return randomBytes(12).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 14)
}

usersRouter.use(requireAuth)

// Any authenticated staff can list the roster (matches the existing users_agent_select RLS
// policy from Phase 1 — agents can already read all users, just not admin-manage them).
usersRouter.get('/', async (req, res) => {
  const result = await withAppRole({ userId: req.user!.id, role: req.user!.role }, (client) =>
    client.query('SELECT id, name, email, role, team, active FROM users ORDER BY name'),
  )
  res.json(result.rows)
})

usersRouter.post('/', requireRole(...ADMIN_ROLES), async (req, res) => {
  const { name, email, password, role, team } = req.body ?? {}
  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !ROLES.includes(role)
  ) {
    res.status(400).json({ error: 'name, email, password, and role (super_admin|admin|agent) are required' })
    return
  }
  if (ADMIN_TIER.has(role as Role) && req.user!.role !== 'super_admin') {
    res.status(403).json({ error: 'Only a super_admin can create an admin-tier account' })
    return
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12)
    const result = await withAppRole({ userId: req.user!.id, role: req.user!.role }, (client) =>
      client.query(
        `INSERT INTO users (name, email, password_hash, role, team) VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, email, role, team, active`,
        [name, email, passwordHash, role, team ?? null],
      ),
    )
    res.status(201).json(result.rows[0])
  } catch (err) {
    const code = pgErrorCode(err)
    if (code === '23505') {
      res.status(409).json({ error: 'A user with that email already exists' })
      return
    }
    if (code === '42501') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    throw err
  }
})

usersRouter.patch('/:id', requireRole(...ADMIN_ROLES), async (req, res) => {
  const { role, team, active } = req.body ?? {}

  const updates: string[] = []
  const params: unknown[] = []

  if (role !== undefined) {
    if (!ROLES.includes(role)) {
      res.status(400).json({ error: 'role must be super_admin, admin, or agent' })
      return
    }
    if (ADMIN_TIER.has(role as Role) && req.user!.role !== 'super_admin') {
      res.status(403).json({ error: 'Only a super_admin can grant an admin-tier role' })
      return
    }
    params.push(role)
    updates.push(`role = $${params.length}`)
  }
  if (team !== undefined) {
    params.push(team)
    updates.push(`team = $${params.length}`)
  }
  if (active !== undefined) {
    params.push(Boolean(active))
    updates.push(`active = $${params.length}`)
  }

  if (updates.length === 0) {
    res.status(400).json({ error: 'No valid fields to update' })
    return
  }

  try {
    const result = await withAppRole({ userId: req.user!.id, role: req.user!.role }, async (client) => {
      // Non-super_admins can't touch an existing admin-or-above account at all (other than
      // their own row), regardless of which field is being changed.
      if (req.user!.role !== 'super_admin' && req.params.id !== req.user!.id) {
        const target = await client.query<{ role: Role }>('SELECT role FROM users WHERE id = $1', [
          req.params.id,
        ])
        if (target.rows[0] && ADMIN_TIER.has(target.rows[0].role)) {
          return 'forbidden' as const
        }
      }
      params.push(req.params.id)
      return client.query(
        `UPDATE users SET ${updates.join(', ')} WHERE id = $${params.length}
         RETURNING id, name, email, role, team, active`,
        params,
      )
    })

    if (result === 'forbidden') {
      res.status(403).json({ error: 'Only a super_admin can modify an admin-tier account' })
      return
    }
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'User not found' })
      return
    }
    res.json(result.rows[0])
  } catch (err) {
    const code = pgErrorCode(err)
    if (code === '42501') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    if (code === '22P02') {
      res.status(404).json({ error: 'User not found' })
      return
    }
    throw err
  }
})

// Admin-mediated password reset — there's no outbound email capability yet (Gmail is
// provisioned-not-connected, see implementation-plan.md Phase 3), so self-service "forgot
// password" isn't possible. Instead an admin generates a new temporary password here and
// hands it to the user out of band; it's returned once in this response and never logged
// (the request logger only logs method/path/status, never bodies — see server/src/lib/request-logger.ts)
// or stored anywhere in plaintext.
usersRouter.post('/:id/reset-password', requireRole(...ADMIN_ROLES), async (req, res) => {
  try {
    const tempPassword = generateTempPassword()
    const passwordHash = await bcrypt.hash(tempPassword, 12)

    const result = await withAppRole({ userId: req.user!.id, role: req.user!.role }, async (client) => {
      if (req.user!.role !== 'super_admin' && req.params.id !== req.user!.id) {
        const target = await client.query<{ role: Role }>('SELECT role FROM users WHERE id = $1', [
          req.params.id,
        ])
        if (target.rows[0] && ADMIN_TIER.has(target.rows[0].role)) {
          return 'forbidden' as const
        }
      }
      return client.query(
        `UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING id, name, email`,
        [passwordHash, req.params.id],
      )
    })

    if (result === 'forbidden') {
      res.status(403).json({ error: "Only a super_admin can reset an admin-tier account's password" })
      return
    }
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'User not found' })
      return
    }
    res.json({ ...result.rows[0], temporary_password: tempPassword })
  } catch (err) {
    if (pgErrorCode(err) === '22P02') {
      res.status(404).json({ error: 'User not found' })
      return
    }
    throw err
  }
})
