import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { pool } from '../db'
import { requireAuth } from './middleware'
import { createLoginLimiter } from '../lib/rate-limit'

export const authRouter = Router()

const REMEMBER_ME_MAX_AGE = 1000 * 60 * 60 * 24 * 30 // 30 days
const DEFAULT_MAX_AGE = 1000 * 60 * 60 * 24 // 1 day — session still auto-prunes (Phase 10.3)

authRouter.post('/login', createLoginLimiter(), async (req, res) => {
  const { email, password, rememberMe } = req.body ?? {}
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'email and password are required' })
    return
  }

  const result = await pool.query<{ id: string; password_hash: string; active: boolean }>(
    'SELECT id, password_hash, active FROM users WHERE email = $1',
    [email],
  )
  const user = result.rows[0]
  if (!user || !user.active || !(await bcrypt.compare(password, user.password_hash))) {
    res.status(401).json({ error: 'Invalid email or password' })
    return
  }

  req.session.regenerate((err) => {
    if (err) {
      res.status(500).json({ error: 'Failed to create session' })
      return
    }
    req.session.userId = user.id
    req.session.cookie.maxAge = rememberMe === true ? REMEMBER_ME_MAX_AGE : DEFAULT_MAX_AGE
    res.json({ ok: true })
  })
})

authRouter.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      res.status(500).json({ error: 'Failed to log out' })
      return
    }
    res.clearCookie('connect.sid')
    res.json({ ok: true })
  })
})

authRouter.get('/me', requireAuth, (req, res) => {
  res.json(req.user)
})
