// M4 against the live backend: a Roulette session shared by the group.
// A organizes (A + X on court), B isn't playing yet. B sees the same board,
// taps I'm here and shows up in A's line; X starts the court and A sees it
// live. Deletes its data every run.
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

async function join(page: Page, code: string) {
  await page.getByRole('dialog', { name: 'Join or start a group' }).getByRole('button', { name: 'Join with a code' }).click()
  await page.getByLabel('Group code').fill(code)
  await page.getByRole('button', { name: 'Join group' }).click()
  await expect(page.getByText(prefix).first()).toBeVisible()
}

test('the group shares one Roulette board', async ({ browser }) => {
  const [nameA, nameB, nameX] = [`${prefix} A`, `${prefix} B`, `${prefix} X`]
  const a = await createProfile(browser, nameA)
  await a.getByRole('dialog', { name: 'Join or start a group' }).getByRole('button', { name: 'Start a group' }).click()
  await a.getByLabel('Group name').fill(prefix)
  await a.getByRole('button', { name: 'Start group' }).click()
  const code = (await a.getByLabel(/^Group code /).first().getAttribute('aria-label'))!.replace('Group code ', '')
  const b = await createProfile(browser, nameB)
  await join(b, code)
  const x = await createProfile(browser, nameX)
  await join(x, code)

  // A spins singles with A and X; B is not playing yet.
  await expect(async () => {
    await a.goto('/matches/new')
    await a.getByRole('button', { name: new RegExp(`${nameX}$`) }).click({ timeout: 3_000 })
    await a.getByRole('button', { name: new RegExp(`${nameA}$`) }).click({ timeout: 3_000 })
    await expect(a.getByText('2 picked', { exact: true })).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 45_000 })
  await a.getByRole('radio', { name: 'Singles' }).click()
  await a.getByRole('button', { name: 'Spin' }).click()
  await expect(a.getByText(/Organizer: .* \(you\)/)).toBeVisible({ timeout: 15_000 })

  // B sees the same board, without organizer buttons, and joins the line.
  await expect(async () => {
    await b.goto('/matches/new')
    await expect(b.getByText(`Organizer: ${nameA}`)).toBeVisible({ timeout: 5_000 })
  }).toPass({ timeout: 45_000 })
  await expect(b.getByRole('button', { name: 'End session' })).toHaveCount(0)
  await expect(b.getByRole('button', { name: /Start court/ })).toHaveCount(0)
  await b.getByRole('button', { name: "I'm here" }).click()
  await expect(b.getByText("You're #1 in line")).toBeVisible({ timeout: 15_000 })

  // A sees B in the line without reloading (Realtime or the 10 s poll).
  const line = a.getByRole('region', { name: 'Sitting out' })
  await expect(line.getByText(nameB)).toBeVisible({ timeout: 20_000 })

  // X, on the court, starts it; A sees it live.
  await expect(async () => {
    await x.goto('/matches/new')
    await expect(x.getByText("You're on Court 1 · head over")).toBeVisible({ timeout: 5_000 })
  }).toPass({ timeout: 45_000 })
  await x.getByRole('button', { name: 'Start court 1' }).click()
  await expect(x.getByText('Live', { exact: true })).toBeVisible({ timeout: 15_000 })
  await expect(a.getByRole('region', { name: 'Court 1' }).getByText('Live', { exact: true })).toBeVisible({ timeout: 45_000 })

  // The server holds one active session for the group, with the started court.
  const { data } = await adminClient().from('roulette_sessions').select('organizer_id, status, version, state').eq('status', 'active')
  const mine = (data ?? []).filter((r) => r.organizer_id === ids[0])
  expect(mine).toHaveLength(1)
  expect(mine[0]!.state.session.courts[0].matchId).toBeTruthy()
  expect(mine[0]!.state.session.queue).toEqual([ids[1]])
})
