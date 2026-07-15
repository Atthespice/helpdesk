import type { NextFunction, Request, Response } from 'express'
import { withAppRole } from '../db'
import type { AuthUser } from './types'

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const userId = req.session.userId
  if (!userId) {
    res.status(401).json({ error: 'Not authenticated' })
    return
  }

  // Role isn't known yet at this point — the users_self_select RLS policy allows a user to
  // read their own row by app.user_id alone, which is what resolves the role below.
  const user = await withAppRole({ userId }, async (client) => {
    const result = await client.query<AuthUser>(
      'SELECT id, name, email, role, team, active FROM users WHERE id = $1 AND active = true',
      [userId],
    )
    return result.rows[0]
  })
  if (!user) {
    res.status(401).json({ error: 'Not authenticated' })
    return
  }

  req.user = user
  next()
}

// Admin-tier: routes gated to "any admin" should accept both — super_admin is a superset of
// admin, not a separate track. Only the user-management hierarchy in users/routes.ts
// distinguishes between them (who can touch an admin-or-above account).
export const ADMIN_ROLES: AuthUser['role'][] = ['admin', 'super_admin']

export function requireRole(...roles: AuthUser['role'][]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    next()
  }
}
