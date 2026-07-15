import { test, expect } from '@playwright/test'

const email = process.env.E2E_ADMIN_EMAIL
const password = process.env.E2E_ADMIN_PASSWORD

test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set in client/.env')

async function loginAsAdmin(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')
}

test('admin nav links reach users, KB audit, SLA config, and dashboard pages', async ({ page }) => {
  await loginAsAdmin(page)

  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page).toHaveURL('/admin/dashboard')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByText('Open tickets')).toBeVisible()
  await expect(page.getByText('Overdue tickets')).toBeVisible()

  await page.getByRole('link', { name: 'Users' }).click()
  await expect(page).toHaveURL('/admin/users')
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible()
  await expect(page.getByText(email!)).toBeVisible()

  await page.getByRole('link', { name: 'KB Audit' }).click()
  await expect(page).toHaveURL('/admin/kb')
  await expect(page.getByRole('heading', { name: 'KB Audit' })).toBeVisible()

  await page.getByRole('link', { name: 'SLA Config' }).click()
  await expect(page).toHaveURL('/admin/sla')
  await expect(page.getByRole('heading', { name: 'SLA Config' })).toBeVisible()
  await expect(page.getByText('technical issue')).toBeVisible()
})

test('creates a new agent from the admin users page', async ({ page }) => {
  await loginAsAdmin(page)
  await page.goto('/admin/users')

  const newEmail = `e2e-agent-${Date.now()}@helpdesk.local`
  await page.getByLabel('Name').fill('E2E Agent')
  await page.getByLabel('Email').fill(newEmail)
  await page.getByLabel('Password').fill('e2e-test-pass-123')
  await page.getByLabel('Team').fill('Support')
  await page.getByRole('button', { name: 'Add user' }).click()

  await expect(page.getByText(newEmail)).toBeVisible()
})

test('updates an SLA duration and it persists on reload', async ({ page }) => {
  await loginAsAdmin(page)
  await page.goto('/admin/sla')

  const row = page.locator('div.rounded-xl.border', { hasText: 'billing' }).first()
  const input = row.locator('input[type=number]')
  await input.fill('30')
  await row.getByRole('button', { name: 'Save' }).click()
  await expect(row.getByRole('button', { name: 'Save' })).toBeEnabled()

  await page.reload()
  const reloadedRow = page.locator('div.rounded-xl.border', { hasText: 'billing' }).first()
  await expect(reloadedRow.locator('input[type=number]')).toHaveValue('30')

  await reloadedRow.locator('input[type=number]').fill('24')
  await reloadedRow.getByRole('button', { name: 'Save' }).click()
})

test('non-admin visitors are redirected away from admin routes', async ({ page, request }) => {
  await loginAsAdmin(page)
  const cookies = await page.context().cookies()
  const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ')
  const apiURL = process.env.VITE_API_URL ?? 'http://localhost:3001'

  const agentEmail = `e2e-nonadmin-${Date.now()}@helpdesk.local`
  const createResp = await request.post(`${apiURL}/users`, {
    headers: { Cookie: cookieHeader },
    data: { name: 'E2E Non-admin', email: agentEmail, password: 'e2e-test-pass-123', role: 'agent', team: 'Support' },
  })
  expect(createResp.ok()).toBeTruthy()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.getByLabel('Email').fill(agentEmail)
  await page.getByLabel('Password').fill('e2e-test-pass-123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')

  await page.goto('/admin/dashboard')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: 'Dashboard' })).not.toBeVisible()
})

test('hamburger menu toggles nav links on a small viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await loginAsAdmin(page)

  await expect(page.getByRole('link', { name: 'Dashboard' })).not.toBeVisible()

  await page.getByRole('button', { name: 'Toggle menu' }).click()
  await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Users' })).toBeVisible()

  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page).toHaveURL('/admin/dashboard')
})
