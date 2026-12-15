// M18-M20 live E2E hardening (M21D):
// - Zero-crash & zero-hang sweep across core routes (catches Realtime channel collisions & empty-games hangs)
// - Visual FX sheet + Profile Flex Share Card on /me
// - Post-game Kudos -> Realtime sync -> /inbox & /me
// - Public read-only live tournament spectator link (/watch/tournament/:id)
// Deletes all created data in afterAll.
import { expect, test, type Browser, type Page } from '@playwright/test'
import { adminClient, cleanupPlayers, e2eCreds, remainingPlayers, sweepStale } from './support/backend'

test.describe.configure({ mode: 'serial' })

const runId = Date.now().toString(36)
const prefix = `E2E ${runId}`
const pin = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')
const ids: string[] = []

test.skip(!e2eCreds(), 'not run — no backend credentials')

test.beforeAll(async () => {
  await sweepStale()
})

test.afterAll(async () => {
  if (!e2eCreds()) return
  const { data } = await adminClient().from('players').select('id').like('display_name', `${prefix}%`)
  await cleanupPlayers([...new Set([...ids, ...(data ?? []).map((p) => p.id as string)])])
  expect(await remainingPlayers(prefix)).toBe(0)
})

function attachErrorCollector(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`)
  })
  return errors
}

async function createProfile(browser: Browser, name: string): Promise<{ page: Page; errors: string[] }> {
  const page = await (await browser.newContext()).newPage()
  const errors = attachErrorCollector(page)
  await page.goto('/create-profile')
  await page.getByLabel('Display name').fill(name)
  await page.locator('label').filter({ has: page.getByRole('radio', { name: '🥒' }) }).click()
  const p = pin()
  await page.getByLabel('6-digit PIN').fill(p)
  await page.getByLabel('Confirm PIN').fill(p)
  await page.getByRole('button', { name: 'Create profile' }).click()
  await page.waitForURL('**/home')
  ids.push(await page.evaluate(() => localStorage.getItem('pickle.session.player_id')!))
  return { page, errors }
}

test('core routes load cleanly without crashes or stuck loading, plus VFX & Profile Share Card', async ({ browser }) => {
  const nameA = `${prefix} A`
  const { page: a, errors } = await createProfile(browser, nameA)

  await a.getByRole('dialog', { name: 'Join or start a group' }).getByRole('button', { name: 'Start a group' }).click()
  await a.getByLabel('Group name').fill(prefix)
  await a.getByRole('button', { name: 'Start group' }).click()
  await expect(a.getByLabel(/^Group code /).first()).toBeVisible()

  for (const route of ['/home', '/me', '/play', '/groups', '/rankings', '/inbox', '/activity']) {
    await a.goto(route)
    await expect(a.getByText("Couldn't load this screen")).toHaveCount(0)
    await expect(a.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 })
  }

  // VFX Sheet + Profile Flex Share Card on /me
  await a.goto('/me')
  await a.getByRole('button', { name: 'Visual FX' }).click()
  const fxDialog = a.getByRole('dialog', { name: 'Particle FX' })
  await expect(fxDialog).toBeVisible()
  await expect(fxDialog.getByRole('tab', { name: 'Mythic' })).toBeVisible()
  await fxDialog.getByRole('button', { name: 'Close' }).click()
  await expect(fxDialog).toHaveCount(0)

  await a.getByRole('button', { name: 'Share card' }).click()
  const shareDialog = a.getByRole('dialog', { name: 'Share card' })
  await expect(shareDialog).toBeVisible()
  const previewImg = shareDialog.getByRole('img', { name: 'Share card preview' })
  await expect(previewImg).toBeVisible()
  const src = (await previewImg.getAttribute('src')) ?? ''
  expect(decodeURIComponent(src)).toContain(nameA)
  await expect(shareDialog.getByRole('button', { name: 'Download PNG' })).toBeVisible()
  await shareDialog.getByRole('button', { name: 'Close' }).click()

  expect(errors).toEqual([])
})

test('post-game kudos syncs to recipient inbox and public spectator link renders read-only', async ({ browser }) => {
  const nameA = `${prefix} C`
  const nameB = `${prefix} D`
  const { page: a, errors: errA } = await createProfile(browser, nameA)
  await a.getByRole('dialog', { name: 'Join or start a group' }).getByRole('button', { name: 'Start a group' }).click()
  await a.getByLabel('Group name').fill(`${prefix} Crew`)
  await a.getByRole('button', { name: 'Start group' }).click()
  const code = (await a.getByLabel(/^Group code /).first().getAttribute('aria-label'))!.replace('Group code ', '')
  const { data: createdGroup } = await adminClient().from('groups').select('id').eq('name', `${prefix} Crew`).single()
  const groupId = createdGroup!.id as string

  const { page: b, errors: errB } = await createProfile(browser, nameB)
  await b.getByRole('dialog', { name: 'Join or start a group' }).getByRole('button', { name: 'Join with a code' }).click()
  await b.getByLabel('Group code').fill(code)
  await b.getByRole('button', { name: 'Join group' }).click()
  await expect(b.getByText(`${prefix} Crew`).first()).toBeVisible()

  // A starts and finishes a singles match 11-0
  await expect(async () => {
    await a.goto('/matches/new')
    await a.getByRole('button', { name: 'Everyone' }).click({ timeout: 3_000 })
    await expect(a.getByText('2 picked', { exact: true })).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 45_000 })
  await a.getByRole('radio', { name: 'Singles' }).click()
  await a.getByRole('button', { name: 'Spin' }).click()
  await a.getByRole('button', { name: 'Start court 1' }).click()
  await a.getByRole('link', { name: 'Score', exact: true }).click()
  await a.waitForURL('**/score')
  const matchId = a.url().split('/matches/')[1]!.split('/')[0]!

  for (let i = 0; i < 11; i++) {
    await a.getByRole('button', { name: /^Rally won by / }).first().click()
  }
  await a.getByRole('button', { name: 'Save result' }).click()

  // Give kudos to B via the match detail page (tapping a tag auto-saves & syncs to Supabase)
  await a.goto(`/matches/${matchId}`)
  const giveKudosBtn = a.getByRole('button', { name: /Give kudos/i })
  await expect(giveKudosBtn).toBeVisible({ timeout: 15_000 })
  await giveKudosBtn.click()
  const kudosDialog = a.getByRole('dialog', { name: 'Give kudos' })
  await expect(kudosDialog).toBeVisible()
  await kudosDialog.getByRole('button', { name: /Soft Game/i }).click()
  await kudosDialog.getByRole('button', { name: 'Close' }).click()
  await expect(kudosDialog).toHaveCount(0)

  // Wait for player_kudos row to reach Supabase
  await expect(async () => {
    const { data } = await adminClient().from('player_kudos').select('id').eq('match_id', matchId)
    expect((data ?? []).length).toBeGreaterThanOrEqual(1)
  }).toPass({ timeout: 20_000 })

  // B sees the kudos in /inbox without getting stuck loading
  await expect(async () => {
    await b.goto('/inbox')
    await expect(b.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 10_000 })
    await expect(b.getByText(/gave you/i).first()).toBeVisible({ timeout: 5_000 })
  }).toPass({ timeout: 30_000 })

  // A creates a tournament, and a brand-new logged-out context opens /watch/tournament/:id
  await a.goto(`/groups/${groupId}/tournaments/new`)
  await a.getByLabel('Name', { exact: true }).fill(`${prefix} Open`)
  await a.getByRole('button', { name: 'Create tournament' }).click()
  await a.waitForURL(/\/tournaments\/[0-9a-f-]{36}/)
  const tournamentId = a.url().split('/tournaments/')[1]!.split(/[/?#]/)[0]!

  const anonContext = await browser.newContext()
  const spectator = await anonContext.newPage()
  const errSpec = attachErrorCollector(spectator)
  await spectator.goto(`/watch/tournament/${tournamentId}`)
  await expect(spectator.getByRole('heading', { level: 1, name: `${prefix} Open` })).toBeVisible({ timeout: 15_000 })
  await expect(spectator.getByText(/Spectator view/i).first()).toBeVisible()
  await expect(spectator.getByText("Couldn't load this screen")).toHaveCount(0)
  await anonContext.close()

  expect(errA).toEqual([])
  expect(errB).toEqual([])
  expect(errSpec).toEqual([])
})
