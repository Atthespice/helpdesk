import { test, expect } from '@playwright/test'

const email = process.env.E2E_ADMIN_EMAIL
const password = process.env.E2E_ADMIN_PASSWORD

test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set in client/.env')

test('shows linked student info on the ticket detail page when the requester matches a cached student', async ({
  page,
  request,
}) => {
  const apiURL = process.env.VITE_API_URL ?? 'http://localhost:3001'
  const createResp = await request.post(`${apiURL}/tickets/web`, {
    data: {
      name: 'Priya Test',
      email: 'priya@student.edu',
      subject: `E2E student panel test ${Date.now()}`,
      message: 'Testing the student context panel.',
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
  await expect(page.getByRole('heading', { name: 'Student', exact: true })).toBeVisible()
  await expect(page.getByText('Priya Test')).toBeVisible()
  await expect(page.getByText('Computer Science')).toBeVisible()
  await expect(page.getByText('enrolled')).toBeVisible()
})
