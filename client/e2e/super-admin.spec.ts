import { test, expect } from '@playwright/test'

const email = process.env.E2E_ADMIN_EMAIL
const password = process.env.E2E_ADMIN_PASSWORD

test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set in client/.env')

test('login page offers remember me and a forgot-password note (no self-service reset)', async ({
  page,
}) => {
  await page.goto('/login')
  await expect(page.getByLabel('Remember me')).toBeVisible()
  await expect(page.getByText(/ask an admin to reset it/i)).toBeVisible()
})

test('super admin resets a user password and sees a one-time reveal', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/admin/users')
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible()

  const row = page.locator('tbody tr', { hasText: 'test-agent@helpdesk.local' }).first()
  await row.getByRole('button', { name: 'Reset password' }).click()

  await expect(page.getByText(/New temporary password for/)).toBeVisible()
  await expect(page.locator('code')).toBeVisible()

  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText(/New temporary password for/)).not.toBeVisible()
})

test('a plain admin cannot touch a super_admin account', async ({ page, request }) => {
  const apiURL = process.env.VITE_API_URL ?? 'http://localhost:3001'

  await page.goto('/login')
  await page.getByLabel('Email').fill('testadmin@helpdesk.local')
  await page.getByLabel('Password').fill('MSXLsdKrrpbih')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')

  const cookies = await page.context().cookies()
  const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ')
  const meResp = await request.get(`${apiURL}/auth/me`, { headers: { Cookie: cookieHeader } })
  const me = await meResp.json()
  expect(me.role).toBe('admin')

  await page.goto('/admin/users')
  const superAdminRow = page.locator('tbody tr', { hasText: email! }).first()
  await expect(superAdminRow.getByRole('button', { name: 'Reset password' })).toBeDisabled()
  await expect(superAdminRow.locator('select')).toBeDisabled()

  const usersResp = await request.get(`${apiURL}/users`, { headers: { Cookie: cookieHeader } })
  const users: { id: string; email: string }[] = await usersResp.json()
  const superAdmin = users.find((u) => u.email === email)!

  const resetResp = await request.post(`${apiURL}/users/${superAdmin.id}/reset-password`, {
    headers: { Cookie: cookieHeader },
  })
  expect(resetResp.status()).toBe(403)
})
