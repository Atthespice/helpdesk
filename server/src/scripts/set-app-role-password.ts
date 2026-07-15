import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { pool } from '../db'

// Generates its own password and writes APP_DATABASE_URL straight to .env, rather than
// accepting the password as a CLI argument or printing it, so it never lands in shell
// history or a transcript.

const password = randomBytes(18).toString('base64url')
const escaped = password.replace(/'/g, "''")
await pool.query(`ALTER ROLE app_role WITH PASSWORD '${escaped}'`)
await pool.end()

const envPath = new URL('../../.env', import.meta.url)
const env = readFileSync(envPath, 'utf8')

const dbUrl = new URL(process.env.DATABASE_URL!)
const appUrl = new URL(process.env.DATABASE_URL!)
appUrl.username = `app_role.${dbUrl.username.split('.')[1]}`
appUrl.password = password

const line = `APP_DATABASE_URL=${appUrl.toString()}`
const updated = /^APP_DATABASE_URL=.*$/m.test(env)
  ? env.replace(/^APP_DATABASE_URL=.*$/m, line)
  : `${env.trimEnd()}\n${line}\n`

writeFileSync(envPath, updated)
console.log('app_role password rotated; APP_DATABASE_URL written to server/.env.')
