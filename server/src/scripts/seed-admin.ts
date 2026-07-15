import bcrypt from 'bcryptjs'
import { pool } from '../db'

const [name, email, password] = process.argv.slice(2)

if (!name || !email || !password) {
  console.error('Usage: bun run seed:admin -- "<name>" "<email>" "<password>"')
  process.exit(1)
}

const passwordHash = await bcrypt.hash(password, 12)

const result = await pool.query(
  `INSERT INTO users (name, email, password_hash, role, active)
   VALUES ($1, $2, $3, 'admin', true)
   ON CONFLICT (email) DO NOTHING
   RETURNING id`,
  [name, email, passwordHash],
)

if (result.rowCount === 0) {
  console.log(`A user with email ${email} already exists — no changes made.`)
} else {
  console.log(`Created admin user ${email}.`)
}

await pool.end()
