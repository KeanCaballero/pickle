import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { seedDemo } from './seed'

test.use({ reducedMotion: 'no-preference', hasTouch: true })

/** Dispatch a realistic single-finger touch drag sequence in the browser. */
async function touchSwipe(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  steps = 8,
) {
  await page.evaluate(
    async ({ from: a, to: b, steps: n }) => {
      const target = document.elementFromPoint(a.x, a.y) ?? document.body
      const mkTouch = (x: number, y: number) =>
        new Touch({
          identifier: 1,
          target,
          clientX: x,
          clientY: y,
          pageX: x + window.scrollX,
          pageY: y + window.scrollY,
          radiusX: 12,
          radiusY: 12,
          force: 0.8,
        })
      const t0 = mkTouch(a.x, a.y)
      target.dispatchEvent(
        new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t0], targetTouches: [t0], changedTouches: [t0] }),
      )
      for (let i = 1; i <= n; i++) {
        const p = i / n
        const tx = a.x + (b.x - a.x) * p
        const ty = a.y + (b.y - a.y) * p
        const tm = mkTouch(tx, ty)
        const moveTarget = target.isConnected ? target : document.body
        moveTarget.dispatchEvent(
          new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [tm], targetTouches: [tm], changedTouches: [tm] }),
        )
        await new Promise((r) => setTimeout(r, 14))
      }
      const te = mkTouch(b.x, b.y)
      const endTarget = target.isConnected ? target : document.body
      endTarget.dispatchEvent(
        new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [te] }),
      )
    },
    { from, to, steps },
  )
}

/** Check zero horizontal overflow on the page. */
async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1)
}

/** Check zero serious/critical WCAG 2.2 AA violations. */
async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

test.describe('AAA Mobile Navigation (10 features)', () => {
  test.beforeEach(async ({}, info) => {
    test.skip(!info.project.name.startsWith('phone'), 'phone viewports only')
  })

  test('1, 3, 4, 5: Floating pill, animated icons, shrinks on scroll, and collapsing title', async ({ page }) => {
    await seedDemo(page)
    await page.goto('/home')
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)

    // 1. Floating pill geometry: detached above bottom edge, fits cleanly within viewport width
    const dock = page.locator('[data-nav-dock]')
    const pill = dock.locator('.pk-floating-pill')
    const searchOrb = dock.locator('[data-thumb-search]')
    const vp = page.viewportSize()!
    const pillBox = (await pill.boundingBox())!
    const orbBox = (await searchOrb.boundingBox())!

    expect(pillBox.x).toBeGreaterThanOrEqual(6)
    expect(orbBox.x + orbBox.width).toBeLessThanOrEqual(vp.width - 6)
    expect(pillBox.x + pillBox.width).toBeLessThanOrEqual(orbBox.x)
    expect(pillBox.y + pillBox.height).toBeLessThan(vp.height - 4)
    expect(orbBox.height).toBeGreaterThanOrEqual(44)
    expect(orbBox.width).toBeGreaterThanOrEqual(44)

    // Every tab label fits on a single line without clipping
    const clippedTabs = await page.locator('nav[aria-label="Primary"] a .pk-pill-label').evaluateAll((els) =>
      els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent),
    )
    expect(clippedTabs).toEqual([])

    // 3. Active icon is marked animated & active
    await expect(page.locator('nav[aria-label="Primary"] a[aria-current="page"] svg[data-active="true"]')).toHaveCount(1)

    // Switch to Rankings (long scrollable list) to verify scroll compaction (#4) + collapsing title (#5)
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Rankings' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Rankings' })).toBeVisible()
    await page.waitForLoadState('networkidle')

    // Ensure enough scroll height to exercise scroll-down condensation & collapsing title
    await page.evaluate(() => {
      document.querySelector('main')!.style.minHeight = '1800px'
    })
    const expandedHeight = (await pill.boundingBox())!.height

    // Scroll smoothly down in increments so scroll-direction anchor triggers compaction
    await page.evaluate(async () => {
      for (let y = 40; y <= 360; y += 40) {
        window.scrollTo(0, y)
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      }
    })

    // 4. Floating pill shrinks on scroll down
    await expect(dock).toHaveAttribute('data-condensed', 'true')
    await page.waitForTimeout(260)
    const condensedHeight = (await pill.boundingBox())!.height
    expect(condensedHeight).toBeLessThan(expandedHeight)
    expect(condensedHeight).toBeGreaterThanOrEqual(44)

    // 5. Collapsing title bar docks at top with still strictly one h1 in DOM
    const collapsedHeader = page.locator('[data-collapsed-header]')
    await expect(collapsedHeader).toBeVisible()
    await expect(collapsedHeader).toContainText('Rankings')
    expect(await page.getByRole('heading', { level: 1 }).count()).toBe(1)

    await expectNoOverflow(page)
    await expectAccessible(page)

    // Tap collapsed title -> scrolls smoothly back to top and expands pill
    await collapsedHeader.getByRole('button', { name: /Scroll to top of Rankings/i }).click()
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeLessThan(20)
    await expect(dock).not.toHaveAttribute('data-condensed', 'true')
  })

  test('2: Search by your thumb opens at thumb level, filters live data, and navigates', async ({ page }) => {
    await seedDemo(page)
    await page.goto('/home')
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()

    await page.locator('[data-thumb-search]').click()
    const dialog = page.getByRole('dialog', { name: 'Quick search' })
    await expect(dialog).toBeVisible()

    // Search input lives in lower half (thumb zone) of mobile viewport
    const input = dialog.getByRole('searchbox', { name: /Search players/i })
    const inputBox = (await input.boundingBox())!
    const vp = page.viewportSize()!
    expect(inputBox.y).toBeGreaterThan(vp.height * 0.5)
    expect(inputBox.height).toBeGreaterThanOrEqual(44)

    await expectNoOverflow(page)
    await expectAccessible(page)

    await input.fill('Sunday Crew')
    await dialog.getByRole('button', { name: /Sunday Crew/i }).click()
    await expect(page).toHaveURL(/\/groups\//)
    await expect(page.getByRole('heading', { level: 1, name: 'Sunday Crew' })).toBeVisible()
  })

  test('7 & 8: Long-press shortcuts and Bar-becomes-a-menu work cleanly', async ({ page }) => {
    await seedDemo(page)
    await page.goto('/home')
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)

    // 7. Long-press on Home (left edge), Play, and Me (right edge) — none clip off screen
    const vp = page.viewportSize()!
    for (const [tabName, menuName] of [
      ['Home', 'Home shortcuts'],
      ['Me', 'Me shortcuts'],
      ['Play', 'Play shortcuts'],
    ] as const) {
      const tab = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: tabName, exact: true })
      const box = (await tab.boundingBox())!
      await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y)
        el?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', button: 0 }))
      }, { x: box.x + box.width / 2, y: box.y + box.height / 2 })
      await page.waitForTimeout(430)
      await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y)
        el?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', button: 0 }))
      }, { x: box.x + box.width / 2, y: box.y + box.height / 2 })

      const pop = page.getByRole('menu', { name: menuName })
      await expect(pop).toBeVisible()
      const popBox = (await pop.boundingBox())!
      expect(popBox.x).toBeGreaterThanOrEqual(4)
      expect(popBox.x + popBox.width).toBeLessThanOrEqual(vp.width - 4)
      if (tabName !== 'Play') {
        await page.keyboard.press('Escape')
        await expect(pop).toBeHidden()
      }
    }

    const popover = page.getByRole('menu', { name: 'Play shortcuts' })
    await expectAccessible(page)

    // Dismiss popover via Pick teams shortcut -> navigates cleanly
    await popover.getByRole('menuitem', { name: /Pick teams manually/i }).click()
    await expect(page).toHaveURL(/\/play\/pick$/)

    // Verify ActionBar clears the Floating Pill cleanly on /play/pick
    const pillBox = (await page.locator('.pk-floating-pill').boundingBox())!
    const actionBox = (await page.locator('main div.fixed').boundingBox())!
    expect(actionBox.y + actionBox.height).toBeLessThanOrEqual(pillBox.y - 4)

    // 8. Bar becomes a menu: tap grip handle to morph floating pill upward
    await page.locator('[data-pill-handle]').click()
    const quickMenu = page.getByRole('region', { name: 'Quick navigation menu' })
    await expect(quickMenu).toBeVisible()
    await expectNoOverflow(page)
    await expectAccessible(page)

    // Navigate from morphed menu to Inbox
    await quickMenu.getByRole('button', { name: /Inbox/i }).click()
    await expect(page).toHaveURL(/\/inbox$/)
  })

  test('6, 9, 10: Swipe to switch tabs, Slide-over side menu, and Swipe back anywhere', async ({ page }) => {
    const groupId = await seedDemo(page)
    await page.goto('/home')
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(200)

    // 6. Swipe left on Home -> switches to Play tab
    await touchSwipe(page, { x: 300, y: 420 }, { x: 110, y: 425 })
    await expect(page).toHaveURL(/\/play$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Roulette' })).toBeVisible()

    // Swipe right on Play -> switches back to Home tab
    await touchSwipe(page, { x: 90, y: 420 }, { x: 280, y: 422 })
    await expect(page).toHaveURL(/\/home$/)

    // 9. Slide-over side menu via header Menu button
    await page.getByRole('button', { name: 'Open menu' }).click()
    const drawer = page.getByRole('dialog', { name: 'Side navigation menu' })
    await expect(drawer).toBeVisible()
    await expectNoOverflow(page)
    await expectAccessible(page)

    // Navigate from side menu into the group detail sub-page
    await drawer.getByRole('link', { name: 'Sunday Crew' }).click()
    await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`))
    await expect(page.getByRole('heading', { level: 1, name: 'Sunday Crew' })).toBeVisible()

    // 10. Swipe back anywhere from middle of sub-page (NOT just edge!) -> navigates back
    await touchSwipe(page, { x: 140, y: 480 }, { x: 320, y: 485 })
    await expect(page).toHaveURL(/\/(home|groups)$/)
  })
})
