import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { seedDemo } from './seed'

const SCREENS: [name: string, path: (groupId: string) => string][] = [
  ['home', () => '/home'],
  ['play', () => '/play'],
  ['groups', () => '/groups'],
  ['rankings', () => '/rankings'],
  ['me', () => '/me'],
  ['group', (g) => `/groups/${g}`],
]

for (const [name, path] of SCREENS) {
  test(`${name}: looks right and has no serious accessibility problems`, async ({ page }) => {
    const groupId = await seedDemo(page)
    await page.goto(path(groupId))
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
    // Fonts and late data both change the page height; let them settle.
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, animations: 'disabled' })

    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
    const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  })
}
