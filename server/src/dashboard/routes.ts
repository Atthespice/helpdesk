import { Router } from 'express'
import { withAppRole } from '../db'
import { requireAuth, requireRole, ADMIN_ROLES } from '../auth/middleware'

export const dashboardRouter = Router()

dashboardRouter.use(requireAuth)

// Admin-only: an agent's RLS-scoped view (assigned+unassigned only) would give a
// misleadingly partial picture for org-wide aggregates like this.
dashboardRouter.get('/stats', requireRole(...ADMIN_ROLES), async (req, res) => {
  const stats = await withAppRole(
    { userId: req.user!.id, role: req.user!.role },
    async (client) => {
      const counts = await client.query(
        `SELECT
           count(*) FILTER (WHERE status != 'resolved') AS open_count,
           count(*) FILTER (WHERE sla_breached AND status != 'resolved') AS overdue_count
         FROM tickets`,
      )

      const byCategory = await client.query(
        `SELECT coalesce(category, '(uncategorized)') AS category, count(*) AS count
         FROM tickets
         GROUP BY category
         ORDER BY count DESC`,
      )

      const avgResolution = await client.query(
        `SELECT avg(extract(epoch FROM (resolved_at - created_at)) / 3600) AS avg_hours
         FROM tickets
         WHERE resolved_at IS NOT NULL`,
      )

      return {
        open_count: Number(counts.rows[0].open_count),
        overdue_count: Number(counts.rows[0].overdue_count),
        volume_by_category: byCategory.rows.map((row) => ({
          category: row.category,
          count: Number(row.count),
        })),
        avg_resolution_hours: avgResolution.rows[0].avg_hours
          ? Number(avgResolution.rows[0].avg_hours)
          : null,
      }
    },
  )
  res.json(stats)
})
