import { Router } from 'express'
import { withAppRole } from '../db'
import { requireAuth, requireRole, ADMIN_ROLES } from '../auth/middleware'
import { pgErrorCode } from '../lib/pg-errors'

export const slaConfigsRouter = Router()

slaConfigsRouter.use(requireAuth)

slaConfigsRouter.get('/', async (req, res) => {
  const result = await withAppRole({ userId: req.user!.id, role: req.user!.role }, (client) =>
    client.query('SELECT category, duration_hours, updated_at FROM sla_configs ORDER BY category'),
  )
  res.json(result.rows)
})

slaConfigsRouter.patch('/:category', requireRole(...ADMIN_ROLES), async (req, res) => {
  const { duration_hours } = req.body ?? {}
  if (typeof duration_hours !== 'number' || duration_hours <= 0) {
    res.status(400).json({ error: 'duration_hours must be a positive number' })
    return
  }

  try {
    const result = await withAppRole({ userId: req.user!.id, role: req.user!.role }, (client) =>
      client.query(
        `UPDATE sla_configs SET duration_hours = $1, updated_at = now() WHERE category = $2
         RETURNING category, duration_hours, updated_at`,
        [duration_hours, req.params.category],
      ),
    )
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'SLA config not found' })
      return
    }
    res.json(result.rows[0])
  } catch (err) {
    if (pgErrorCode(err) === '42501') {
      res.status(403).json({ error: 'Forbidden' })
      return
    }
    throw err
  }
})
