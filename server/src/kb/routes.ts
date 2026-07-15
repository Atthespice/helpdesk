import { Router } from 'express'
import { withAppRole } from '../db'
import { requireAuth, requireRole, ADMIN_ROLES } from '../auth/middleware'
import { pgErrorCode } from '../lib/pg-errors'

export const kbEntriesRouter = Router()

kbEntriesRouter.use(requireAuth)

// Admin-only route gate even though the RLS SELECT policy would allow agents too — KB audit
// is explicitly an admin responsibility (tech-stack.md), defense in depth over relying on
// RLS alone. Omits `embedding` (a 1024-length array, not useful to the client) and joins the
// source ticket's subject so the audit page has something readable to show.
kbEntriesRouter.get('/', requireRole(...ADMIN_ROLES), async (req, res) => {
  const result = await withAppRole({ userId: req.user!.id, role: req.user!.role }, (client) =>
    client.query(
      `SELECT kb.id, kb.source_ticket_id, kb.excluded_by_admin, kb.excluded_reason, kb.created_at,
              t.subject AS ticket_subject
       FROM kb_entries kb
       JOIN tickets t ON t.id = kb.source_ticket_id
       ORDER BY kb.created_at DESC`,
    ),
  )
  res.json(result.rows)
})

kbEntriesRouter.patch('/:id/include', requireRole(...ADMIN_ROLES), async (req, res) => {
  try {
    const entry = await withAppRole({ userId: req.user!.id, role: req.user!.role }, (client) =>
      client.query(
        `UPDATE kb_entries SET excluded_by_admin = false, excluded_reason = NULL WHERE id = $1 RETURNING id, source_ticket_id, excluded_by_admin, excluded_reason, created_at`,
        [req.params.id],
      ),
    )
    if (entry.rowCount === 0) {
      res.status(404).json({ error: 'KB entry not found' })
      return
    }
    res.json(entry.rows[0])
  } catch (err) {
    if (pgErrorCode(err) === '22P02') {
      res.status(404).json({ error: 'KB entry not found' })
      return
    }
    throw err
  }
})

kbEntriesRouter.patch('/:id/exclude', requireRole(...ADMIN_ROLES), async (req, res) => {
  const { reason } = req.body ?? {}
  if (typeof reason !== 'string' || !reason.trim()) {
    res.status(400).json({ error: 'reason is required' })
    return
  }

  try {
    const entry = await withAppRole({ userId: req.user!.id, role: req.user!.role }, (client) =>
      client.query(
        `UPDATE kb_entries SET excluded_by_admin = true, excluded_reason = $1 WHERE id = $2 RETURNING id, source_ticket_id, excluded_by_admin, excluded_reason, created_at`,
        [reason, req.params.id],
      ),
    )

    if (entry.rowCount === 0) {
      res.status(404).json({ error: 'KB entry not found' })
      return
    }
    res.json(entry.rows[0])
  } catch (err) {
    if (pgErrorCode(err) === '22P02') {
      res.status(404).json({ error: 'KB entry not found' })
      return
    }
    throw err
  }
})
