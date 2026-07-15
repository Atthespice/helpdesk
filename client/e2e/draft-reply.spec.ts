import { test, expect } from '@playwright/test'

const email = process.env.E2E_ADMIN_EMAIL
const password = process.env.E2E_ADMIN_PASSWORD

test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set in client/.env')

test('shows a clear error when draft generation is unavailable', async ({ page, request }) => {
  const apiURL = process.env.VITE_API_URL ?? 'http://localhost:3001'
  const createResp = await request.post(`${apiURL}/tickets/web`, {
    data: {
      name: 'Draft Test',
      email: 'draft-test@student.edu',
      subject: `E2E draft reply test ${Date.now()}`,
      message: 'Testing the draft reply panel.',
    },
  })
  expect(createResp.ok()).toBeTruthy()
  const { id: ticketId } = await createResp.json()

  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')

  await page.goto(`/tickets/${ticketId}`)
  await page.getByRole('button', { name: 'Generate draft reply' }).click()
  await expect(page.getByText('Draft generation is currently unavailable.')).toBeVisible({
    timeout: 15000,
  })
})
