import { test, expect } from '@playwright/test'

const email = process.env.E2E_ADMIN_EMAIL
const password = process.env.E2E_ADMIN_PASSWORD

test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set in client/.env')

test('redirects to /login when the session expires mid-use, instead of showing a generic error', async ({
  page,
  context,
}) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')

  const firstRow = page.locator('tbody tr').first()
  await expect(firstRow).toBeVisible()

  // Simulate the session cookie expiring server-side without a page reload (a reload would
  // just hit the existing /auth/me 401 path, which already worked — this exercises the gap:
  // a live page making a follow-up request after the cookie's gone).
  await context.clearCookies()

  await firstRow.locator('a').click()
  await expect(page).toHaveURL(/\/login$/)
})
