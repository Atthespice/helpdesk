import rateLimit from 'express-rate-limit'

// A factory, not a shared instance — each call gets its own counter store, so mounting one
// per route gives each endpoint its own independent quota instead of them draining a single
// combined budget (which is what happens if the same instance is reused across routes).
export function createPublicSubmissionLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
  })
}

// Looser window, tighter count: brute-force login guessing sends many requests fast, so a
// 15-minute cap of 10 attempts per IP slows credential stuffing without locking out a real
// user who just fat-fingers their password a couple of times.
export function createLoginLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
  })
}
