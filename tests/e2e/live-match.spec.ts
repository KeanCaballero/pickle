// M3 against the live backend: a spectator sees the score move without
// reloading (Realtime), and a player on the court takes over scoring.
// Deletes its data every run.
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

async function createProfile(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/create-profile')
  await page.getByLabel('Display name').fill(name)
  await page.locator('label').filter({ has: page.getByRole('radio', { name: '🥒' }) }).click()
  const p = pin()
  await page.getByLabel('6-digit PIN').fill(p)
  await page.getByLabel('Confirm PIN').fill(p)
  await page.getByRole('button', { name: 'Create profile' }).click()
  await page.waitForURL('**/home')
  ids.push(await page.evaluate(() => localStorage.getItem('pickle.session.player_id')!))
  return page
}

test('spectator sees the score live; a player on court takes over scoring', async ({ browser }) => {
  const nameA = `${prefix} A`
  const nameB = `${prefix} B`
  const a = await createProfile(browser, nameA)
  await a.getByRole('dialog', { name: 'Join or start a group' }).getByRole('button', { name: 'Start a group' }).click()
  await a.getByLabel('Group name').fill(prefix)
  await a.getByRole('button', { name: 'Start group' }).click()
  const code = (await a.getByLabel(/^Group code /).first().getAttribute('aria-label'))!.replace('Group code ', '')

  const b = await createProfile(browser, nameB)
  await b.getByRole('dialog', { name: 'Join or start a group' }).getByRole('button', { name: 'Join with a code' }).click()
  await b.getByLabel('Group code').fill(code)
  await b.getByRole('button', { name: 'Join group' }).click()
  await expect(b.getByText(prefix).first()).toBeVisible()

  // A starts a singles match through Roulette.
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
  // M9: the indicator is quiet once synced; wait for nothing to be waiting.
  await expect(a.getByText(/Syncing \d+ change|Offline ·|Sync paused/)).toHaveCount(0, { timeout: 30_000 })

  // B watches. A scores one rally; B's screen updates by itself.
  await expect(async () => {
    await b.goto(`/matches/${matchId}`)
    await expect(b.getByText('Live', { exact: true })).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 45_000 })
  const bScore = () => b.locator('[data-side-score]')
  await expect(bScore().first()).toHaveText('0')
  await a.getByRole('button', { name: /^Rally won by / }).first().click()
  await expect(bScore().first()).toHaveText('1', { timeout: 15_000 })

  // B is on the court: B takes over scoring and scores a rally.
  await b.getByRole('button', { name: 'Score this match' }).click()
  await b.waitForURL('**/score')
  const call = b.getByLabel(/^Score call /)
  const before = (await call.getAttribute('aria-label'))!
  await b.getByRole('button', { name: /^Rally won by / }).first().click()
  await expect(call).not.toHaveAttribute('aria-label', before) // the tap counted on B's phone
  // "Nothing waiting" can show before the upload starts, so wait for the server itself.
  await expect(async () => {
    const { data: m } = await adminClient().from('matches').select('scorer_id, score_a').eq('id', matchId).single()
    expect(m).toEqual({ scorer_id: ids[1], score_a: 2 })
  }).toPass({ timeout: 30_000 })

  // A's phone hands over: its score screen sends A to the match page.
  await a.goto(`/matches/${matchId}/score`)
  await expect(async () => {
    await a.reload()
    await expect(a.getByText(new RegExp(`Scored by ${nameB}`, 'i'))).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 30_000 })
})
