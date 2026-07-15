import type { RequestHandler } from 'express'
import { logger } from './logger'

// Logs method/path/status/duration/user only — never the request body. Ticket subjects,
// messages, and login credentials pass through bodies on this app, and FERPA-covered student
// data must not end up sitting in plaintext log output (see implementation-plan.md's Phase
// 10.6 compliance pass).
export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = process.hrtime.bigint()
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6
    logger.info('request', {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Math.round(durationMs),
      userId: req.user?.id ?? null,
    })
  })
  next()
}
