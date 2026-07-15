import { test, expect } from '@playwright/test'

const email = process.env.E2E_ADMIN_EMAIL
const password = process.env.E2E_ADMIN_PASSWORD

test.skip(!email || !password, 'E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set in client/.env')

test('redirects unauthenticated visitors to /login', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('logs in, lists tickets, and opens a ticket detail page', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'Tickets' })).toBeVisible()

  const firstRow = page.locator('tbody tr').first()
  await expect(firstRow).toBeVisible()
  const subject = await firstRow.locator('a').innerText()

  await firstRow.locator('a').click()
  await expect(page.getByRole('heading', { name: subject })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Messages' })).toBeVisible()

  await page.getByRole('link', { name: '← Back to tickets' }).click()
  await expect(page).toHaveURL('/')
})

test('signs out and is redirected back to /login on next visit', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email!)
  await page.getByLabel('Password').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.goto('/')
  await expect(page).toHaveURL(/\/login$/)
})
