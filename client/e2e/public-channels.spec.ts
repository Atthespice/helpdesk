import { test, expect } from '@playwright/test'

test('submits a web ticket and shows a confirmation', async ({ page }) => {
  await page.goto('/submit')
  await page.getByLabel('Name').fill('E2E Web Student')
  await page.getByLabel('Email').fill('e2e-web@student.edu')
  await page.getByLabel('Subject').fill('E2E web form test')
  await page.getByLabel('Message').fill('This is an automated end-to-end test submission.')
  await page.getByRole('button', { name: 'Submit' }).click()

  await expect(page.getByRole('heading', { name: 'Thanks!' })).toBeVisible()
  await expect(page.getByText(/Reference:/)).toBeVisible()
})

test('starts a chat, sends a message, and sees it echoed back over the websocket', async ({
  page,
}) => {
  await page.goto('/chat')
  await page.getByLabel('Name').fill('E2E Chat Student')
  await page.getByLabel('Email').fill('e2e-chat@student.edu')
  await page.getByLabel('Message').fill('Hello, this is my first message.')
  await page.getByRole('button', { name: 'Start chat' }).click()

  await expect(page.getByText('Connected')).toBeVisible({ timeout: 15000 })
  await expect(page.getByText('Hello, this is my first message.')).toBeVisible()

  await page.getByPlaceholder('Type a message…').fill('Follow-up over the websocket')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Follow-up over the websocket')).toBeVisible()

  // Reload: session persists in localStorage, so it should reconnect and replay history.
  await page.reload()
  await expect(page.getByText('Hello, this is my first message.')).toBeVisible()
  await expect(page.getByText('Follow-up over the websocket')).toBeVisible()
})
