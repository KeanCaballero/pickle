import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { seedDemo } from './seed'

test.use({ reducedMotion: 'no-preference', hasTouch: true })

test.describe('Interactive App Tour & Welcome Tour', () => {
  test('? button launches 6-step spotlight tutorial with zero clipping and WCAG 2.2 AA compliance', async ({ page }) => {
    await seedDemo(page)
    await page.goto('/home')
    await expect(page.getByRole('button', { name: 'App tutorial' }).first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)

    // Click the visible "?" button in the Home header
    await page.locator('[data-tour="tour-help"]').first().click()

    const dialog = page.getByRole('dialog', { name: 'PICKLE interactive tutorial' })
    await expect(dialog).toBeVisible()

    // Check WCAG 2.2 AA accessibility on the active spotlight tutorial
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
    const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])

    const vp = page.viewportSize()!
    const card = dialog.locator('.pk-tour-card')

    // Walk all 6 steps and assert zero viewport clipping & zero horizontal overflow at every step
    for (let step = 0; step < 6; step++) {
      await expect(card).toBeVisible()
      // Let smooth scroll & position settle
      await page.waitForTimeout(260)

      const box = (await card.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(6)
      expect(box.y).toBeGreaterThanOrEqual(6)
      expect(box.x + box.width).toBeLessThanOrEqual(vp.width - 6)
      expect(box.y + box.height).toBeLessThanOrEqual(vp.height - 6)

      const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
      expect(noOverflow).toBe(true)

      if (step < 5) {
        const nextBtn = dialog.getByRole('button', { name: /Next/i })
        expect((await nextBtn.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
        await nextBtn.click()
      } else {
        const doneBtn = dialog.getByRole('button', { name: /Got it!/i })
        expect((await doneBtn.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
        await doneBtn.click()
      }
    }

    await expect(dialog).toBeHidden()
  })

  test('switches seamlessly between Interactive Tutorial and 3-slide Welcome Tour, and launches from /me', async ({ page }) => {
    await seedDemo(page)
    await page.goto('/me')
    await expect(page.getByRole('heading', { level: 1, name: 'Me' })).toBeVisible()

    // Launch interactive tutorial from Me -> Settings
    await page.getByRole('button', { name: /Interactive app tutorial/i }).click()
    await expect(page).toHaveURL(/\/home/)
    const tourDialog = page.getByRole('dialog', { name: 'PICKLE interactive tutorial' })
    await expect(tourDialog).toBeVisible()

    // Switch to 3-slide Welcome Tour
    await tourDialog.getByRole('button', { name: /Welcome tour/i }).click()
    const welcomeDialog = page.getByRole('dialog', { name: 'Welcome to PICKLE' })
    await expect(welcomeDialog).toBeVisible()

    // Advance to final slide and hand off back to Live tour
    await welcomeDialog.getByRole('button', { name: 'Next' }).click()
    await welcomeDialog.getByRole('button', { name: 'Next' }).click()
    await welcomeDialog.getByRole('button', { name: /Live tour/i }).click()

    await expect(welcomeDialog).toBeHidden()
    await expect(page.getByRole('dialog', { name: 'PICKLE interactive tutorial' })).toBeVisible()
  })
})
