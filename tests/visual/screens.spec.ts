import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { seedDemo, seedLiveMatch } from './seed'

/** Another seeded player's id (for the player page). */
const otherPlayer = (page: Page) => page.evaluate(async () => {
  const schemaUrl = '/src/db/schema.ts'
  const { db } = await import(/* @vite-ignore */ schemaUrl)
  return ((await db.players.toArray()) as { id: string; display_name: string }[]).find((p) => p.display_name !== 'Kean')!.id
})

/** Layout rules from the audit, checked before the screenshot so a regression fails here. */
const CHECKS: Record<string, (page: Page) => Promise<void>> = {
  // Audit 22: New match is on screen without scrolling.
  home: async (page) => {
    await expect(page.getByRole('link', { name: 'New match' })).toBeInViewport({ ratio: 1 })
  },
  // Audit 28: no group tab is cut off; each fits the screen once scrolled to.
  group: async (page) => {
    const width = page.viewportSize()!.width
    for (const tab of await page.getByRole('tab').all()) {
      await tab.scrollIntoViewIfNeeded()
      const b = (await tab.boundingBox())!
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width).toBeLessThanOrEqual(width)
    }
    // Back to the start, so the screenshot shows the strip as people first see it.
    await page.getByRole('tablist').evaluate((el) => { el.scrollLeft = 0 })
  },
  // Audit 25: filter labels on Your games are never cut short ("This …").
  history: async (page) => {
    const cut = await page.getByRole('radio').evaluateAll((els) =>
      els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))
    expect(cut).toEqual([])
  },
  // Audit 29: a ranking row's record and form strip stay on one line.
  rankings: async (page) => {
    const meta = page.locator('[data-rank-meta]')
    await expect(meta.first()).toBeVisible()
    for (const m of (await meta.all()).slice(0, 3)) {
      expect((await m.boundingBox())!.height).toBeLessThan(24)
    }
  },
  // Audits 34–35: every control on Me is a full-size tap target.
  me: async (page) => {
    const small = await page.locator('main').evaluate((root) =>
      [...root.querySelectorAll<HTMLElement>('a, button, [role=radio], [role=tab], [role=switch]')]
        .filter((el) => el.offsetParent !== null && el.getBoundingClientRect().height < 43.5)
        .map((el) => `${el.tagName} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().height)}px`))
    expect(small).toEqual([])
  },
}

const SCREENS: [name: string, path: (groupId: string, page: Page) => string | Promise<string>][] = [
  ['home', () => '/home'],
  ['play', () => '/play'],
  ['groups', () => '/groups'],
  ['rankings', () => '/rankings'],
  ['me', () => '/me'],
  ['group', (g) => `/groups/${g}`],
  ['history', () => '/matches'],
  ['player', async (_, page) => `/players/${await otherPlayer(page)}`],
]

for (const [name, path] of SCREENS) {
  test(`${name}: looks right and has no serious accessibility problems`, async ({ page }) => {
    const groupId = await seedDemo(page)
    await page.goto(await path(groupId, page))
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
    // Fonts and late data both change the page height; let them settle.
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await CHECKS[name]?.(page)
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, animations: 'disabled' })

    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
    const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  })
}

// The score screen has no tab bar. In landscape (844×390) both sides must fit with no scrolling.
test('score: looks right and has no serious accessibility problems', async ({ page }, info) => {
  await seedDemo(page)
  const matchId = await seedLiveMatch(page)
  await page.goto(`/matches/${matchId}/score`)
  await expect(page.getByLabel(/^Score call /)).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  if (info.project.name.startsWith('landscape')) {
    // Checked before the screenshot, so a layout that scrolls fails here (audit item 12).
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true)
    for (const n of [/rally won by kean/i, /rally won by mark/i]) {
      await expect(page.getByRole('button', { name: n })).toBeInViewport({ ratio: 1 })
    }
  }
  await expect(page).toHaveScreenshot('score.png', { fullPage: true, animations: 'disabled' })

  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
})
