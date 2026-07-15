import { test, expect } from '@playwright/test'

const email = process.env.E2E_ADMIN_EMAIL
const password = process.env.E2E_ADMIN_PASSWORD

test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set in client/.env')

test('shows priority and SLA badges on ticket list and detail', async ({ page, request }) => {
  const apiURL = process.env.VITE_API_URL ?? 'http://localhost:3001'

  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')

  const cookies = await page.context().cookies()
  const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ')

  const createResp = await request.post(`${apiURL}/tickets`, {
    headers: { Cookie: cookieHeader },
    data: {
      channel: 'web',
      subject: `E2E SLA badge test ${Date.now()}`,
      category: 'billing',
      priority: 'urgent',
    },
  })
  expect(createResp.ok()).toBeTruthy()
  const ticket = await createResp.json()

  await page.goto(`/tickets/${ticket.id}`)
  await expect(page.getByText('urgent', { exact: true })).toBeVisible()
  await expect(page.getByText(/h left|d left|m left/)).toBeVisible()

  await page.goto('/')
  const row = page.locator('tbody tr', { hasText: ticket.subject })
  await expect(row.getByText('urgent', { exact: true })).toBeVisible()
  await expect(row.getByText(/h left|d left|m left/)).toBeVisible()
})
