import { logger } from './logger'

type LogContext = Record<string, unknown>

// Provision, don't connect (same pattern as Gmail/SIS/Voyage — see implementation-plan.md
// Phase 3/5/7 and Phase 10.5): Sentry is the decided error-tracking vendor, but there's no
// Sentry account/DSN yet, so this only emits a structured error log for now. To wire it up
// for real: `bun add @sentry/node`, call `Sentry.init({ dsn: process.env.SENTRY_DSN })` once
// at startup in index.ts, and add `Sentry.captureException(err, { extra: context })` here.
export function captureException(err: unknown, context: LogContext = {}) {
  logger.error(err instanceof Error ? err.message : 'Unknown error', {
    stack: err instanceof Error ? err.stack : undefined,
    ...context,
  })
}
