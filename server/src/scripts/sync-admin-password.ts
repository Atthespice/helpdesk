import { readFileSync } from 'node:fs'
import bcrypt from 'bcryptjs'
import { pool } from '../db'

// Reads the intended admin credentials straight out of client/.env (E2E_ADMIN_EMAIL /
// E2E_ADMIN_PASSWORD) rather than taking the password as a CLI argument, so it never lands
// in shell history or a transcript — same convention as set-app-role-password.ts.

const envPath = new URL('../../../client/.env', import.meta.url)
const env = readFileSync(envPath, 'utf8')

const email = env.match(/^E2E_ADMIN_EMAIL=(.*)$/m)?.[1]?.trim()
const password = env.match(/^E2E_ADMIN_PASSWORD=(.*)$/m)?.[1]?.trim()

if (!email || !password) {
  console.error('E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set in client/.env')
  process.exit(1)
}

const passwordHash = await bcrypt.hash(password, 12)

const result = await pool.query('UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING id', [
  passwordHash,
  email,
])

if (result.rowCount === 0) {
  console.log(`No user found with email ${email} — no changes made.`)
} else {
  console.log(`Password updated for ${email}, matching client/.env's E2E_ADMIN_PASSWORD.`)
}

await pool.end()
