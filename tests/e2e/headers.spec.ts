import { expect, test } from '@playwright/test'

test('sends the security headers', async ({ request }) => {
  const res = await request.get('/')
  const h = res.headers()
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(h['content-security-policy']).toContain("connect-src 'self' https://akigjduhvcqgvqlylcic.supabase.co")
  expect(h['x-content-type-options']).toBe('nosniff')
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin')
  expect(h['x-frame-options']).toBe('DENY')
})

test('no CSP violations', async ({ page }) => {
  const violations: string[] = []
  page.on('console', (m) => { if (/Content.Security.Policy/i.test(m.text())) violations.push(m.text()) })
  for (const path of ['/', '/profiles', '/create-profile']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
  }
  expect(violations).toEqual([])
})

test('service worker registers', async ({ page }) => {
  await page.goto('/')
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toMatch(/localhost:4173\/$/)
})
