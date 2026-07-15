import { createServer } from 'node:http'
import express from 'express'
import session from 'express-session'
import connectPgSimple from 'connect-pg-simple'
import cors from 'cors'
import type { ErrorRequestHandler } from 'express'
import './auth/session-types'
import { pool } from './db'
import { authRouter } from './auth/routes'
import { ticketsRouter } from './tickets/routes'
import { publicTicketsRouter } from './tickets/public-routes'
import { kbEntriesRouter } from './kb/routes'
import { usersRouter } from './users/routes'
import { slaConfigsRouter } from './sla/routes'
import { dashboardRouter } from './dashboard/routes'
import { attachChatServer } from './chat/ws-server'
import { startSlaBreachScheduler } from './sla/scheduler'
import { requestLogger } from './lib/request-logger'
import { captureException } from './lib/error-tracking'
import { logger } from './lib/logger'

const app = express()
const port = process.env.PORT ?? 3001
const clientOrigin = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173'

if (!process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET environment variable is required')
}

app.use(cors({ origin: clientOrigin, credentials: true }))
app.use(express.json())
app.use(requestLogger)

app.use(
  session({
    // pruneSessionInterval is in seconds; connect-pg-simple defaults to 900 (15 min) when
    // omitted, but it's set explicitly here so the expired-session cleanup behavior is a
    // deliberate decision, not an implicit default someone has to go read the library to find.
    store: new (connectPgSimple(session))({ pool, tableName: 'session', pruneSessionInterval: 900 }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      // Baseline only — auth/routes.ts overrides this per-login based on "remember me"
      // (1 day normally, 30 days if checked). saveUninitialized:false means no session row
      // is ever created without going through login, so this value itself is never actually used.
      maxAge: 1000 * 60 * 60 * 24,
    },
  }),
)

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.use('/auth', authRouter)
// Public routes first: they only match /tickets/web and /tickets/chat and call next() for
// everything else, but ticketsRouter's blanket requireAuth would otherwise 401 first if it
// were mounted before this on the same prefix.
app.use('/tickets', publicTicketsRouter)
app.use('/tickets', ticketsRouter)
app.use('/kb-entries', kbEntriesRouter)
app.use('/users', usersRouter)
app.use('/sla-configs', slaConfigsRouter)
app.use('/dashboard', dashboardRouter)

const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  captureException(err, { method: req.method, path: req.path })
  res.status(500).json({ error: 'Internal server error' })
}
app.use(errorHandler)

const httpServer = createServer(app)
attachChatServer(httpServer)
startSlaBreachScheduler()

httpServer.listen(port, () => {
  logger.info('server listening', { port: Number(port) })
})
