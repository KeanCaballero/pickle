import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { seedDemo, seedGame, seedLiveMatch, seedTournament } from './seed'

/** Mariel's id (for the player page). By name: ids are random, so "the first other player" changed run to run. */
const otherPlayer = (page: Page) => page.evaluate(async () => {
  const schemaUrl = '/src/db/schema.ts'
  const { db } = await import(/* @vite-ignore */ schemaUrl)
  return ((await db.players.toArray()) as { id: string; display_name: string }[]).find((p) => p.display_name === 'Mariel')!.id
})

/** No screen scrolls sideways as a whole; wide content (the bracket) scrolls inside its own box. */
const noSidewaysScroll = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

/** Layout rules from the audit, checked before the screenshot so a regression fails here. */
const CHECKS: Record<string, (page: Page) => Promise<void>> = {
  // Audit 36: a fresh device explains PICKLE without scrolling.
  'profiles-empty': async (page) => {
    await expect(page.getByRole('heading', { name: 'New to PICKLE?' })).toBeInViewport()
  },
  // Audit 37: the avatar picker shows where keyboard focus is.
  'create-profile': async (page) => {
    await page.getByRole('radio').first().focus()
    await page.keyboard.press('ArrowRight')
    const ring = await page.evaluate(() => {
      const span = document.activeElement?.nextElementSibling
      const cs = span ? getComputedStyle(span) : null
      return cs && { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) }
    })
    expect(ring?.style).not.toBe('none')
    expect(ring?.width).toBeGreaterThanOrEqual(2)
    await page.locator('body').click({ position: { x: 1, y: 1 } })
  },
  // Audit 38: on phones the bracket scrolls inside its box, never the page.
  tournament: async (page) => {
    if (page.viewportSize()!.width >= 768) return
    const bracket = page.getByRole('region', { name: 'Bracket' })
    expect(await bracket.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  },
  // Tablet: the groups list sits beside the open group.
  'groups-split': async (page) => {
    await expect(page.getByRole('list', { name: 'Your groups' })).toBeInViewport()
    await expect(page.getByRole('heading', { level: 1, name: 'Sunday Crew' })).toBeInViewport()
    // Both panes have their data, not just their headings.
    await expect(page.getByRole('list', { name: 'Your groups' })).toContainText('members')
    await expect(page.locator('[data-rank-meta]').first()).toBeVisible()
  },
  // Audit 22: New match is on screen without scrolling.
  game: async (page) => {
    await expect(page.getByRole('list', { name: 'Waitlist' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Going (4/4)' })).toBeVisible()
  },
  'game-form': async (page) => {
    await expect(page.getByRole('button', { name: 'Post game' })).toBeVisible()
  },
  invite: async (page) => {
    await page.getByRole('button', { name: 'Invite' }).click()
    const sheet = page.getByRole('dialog', { name: 'Invite players' })
    await sheet.getByRole('button', { name: 'Show group code' }).click()
    await expect(sheet.getByRole('img', { name: /^QR code to join / })).toBeVisible()
  },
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

type Opts = { seed?: boolean; nav?: boolean; tabletOnly?: boolean }
const SCREENS: [name: string, path: (groupId: string, page: Page) => string | Promise<string>, opts?: Opts][] = [
  ['home', () => '/home'],
  ['play', () => '/play'],
  ['groups', () => '/groups'],
  ['rankings', () => '/rankings'],
  ['me', () => '/me'],
  ['group', (g) => `/groups/${g}`],
  ['history', () => '/matches'],
  ['player', async (_, page) => `/players/${await otherPlayer(page)}`],
  ['tournament', async (g, page) => `/tournaments/${await seedTournament(page, g)}`],
  ['game', async (g, page) => `/games/${await seedGame(page, g)}`],
  ['game-form', (g) => `/groups/${g}/games/new`],
  ['invite', (g) => `/groups/${g}`],
  ['groups-split', (g) => `/groups/${g}`, { tabletOnly: true }],
  ['profiles-empty', () => '/profiles', { seed: false, nav: false }],
  ['create-profile', () => '/create-profile', { nav: false }],
  ['login', async (_, page) => {
    const kean = await page.evaluate(() => localStorage.getItem('pickle.session.player_id'))
    await page.evaluate(() => localStorage.removeItem('pickle.session.player_id'))
    return `/login/${kean}`
  }, { nav: false }],
  ['alerts', () => '/alerts', { nav: false }],
  ['landing', () => '/', { seed: false, nav: false }],
]

/**
 * A full-page screenshot briefly resizes the window, which flips the 768px media query and
 * swaps the tablet layout mid-capture. Hold that query at the value for this run's real width.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window)
    const wide = innerWidth >= 768
    window.matchMedia = (q: string) => {
      if (q !== '(min-width: 768px)') return real(q)
      return {
        matches: wide, media: q, onchange: null,
        addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
      } as MediaQueryList
    }
  })
})

for (const [name, path, opts = {}] of SCREENS) {
  test(`${name}: looks right and has no serious accessibility problems`, async ({ page }, info) => {
    test.skip(!!opts.tabletOnly && !info.project.name.startsWith('tablet'), 'tablet layout only')
    let groupId = ''
    if (opts.seed === false) {
      await page.clock.setFixedTime(new Date('2026-12-14T09:00:00+08:00'))
    } else groupId = await seedDemo(page)
    await page.goto(await path(groupId, page))
    if (opts.nav === false) await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    else await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
    // Fonts and late data both change the page height; let them settle.
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await noSidewaysScroll(page)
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
