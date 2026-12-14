// The master prompt's key scenario (§20), against the live backend:
// online → set up a match → offline → play the whole game incl. one undo →
// finish → reload offline → match still there → online → events sync once →
// server matches local → rankings update. Deletes its data every run.
import { expect, test, type Browser, type Page } from '@playwright/test'
import { adminClient, cleanupPlayers, e2eCreds, remainingPlayers, sweepStale } from './support/backend'

test.describe.configure({ mode: 'serial' })

const runId = Date.now().toString(36)
const prefix = `E2E ${runId}`
const nameA = `${prefix} A`
const nameB = `${prefix} B`
const pin = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')
const ids: string[] = []

test.skip(!e2eCreds(), 'not run — no backend credentials')

test.beforeAll(async () => {
  await sweepStale()
})

test.afterAll(async () => {
  if (!e2eCreds()) return
  // By id, plus anything with this run's prefix (a profile made before its id was read).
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

/** Events stored on this device for a match (raw IndexedDB, as Dexie keeps them). */
function localEvents(page: Page, matchId: string) {
  return page.evaluate((id) => new Promise<string[]>((resolve, reject) => {
    const open = indexedDB.open('pickle-live') // dbNameFor(false) in src/db/schema.ts
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      try {
        const req = open.result.transaction('match_events').objectStore('match_events').index('match_id').getAll(id)
        req.onsuccess = () => resolve((req.result as { event_id: string }[]).map((e) => e.event_id))
        req.onerror = () => reject(req.error)
      } catch (e) {
        reject(e)
      }
    }
  }), matchId)
}

test('offline match syncs once and ranks', async ({ browser }) => {
  // --- Online: two players, one group --------------------------------------
  const a = await createProfile(browser, nameA)
  // A new profile lands on Home with the "Join or start a group" sheet open.
  await a.getByRole('dialog', { name: 'Join or start a group' }).getByRole('button', { name: 'Start a group' }).click()
  await a.getByLabel('Group name').fill(prefix)
  await a.getByRole('button', { name: 'Start group' }).click()
  const codeLabel = await a.getByLabel(/^Group code /).first().getAttribute('aria-label')
  const code = codeLabel!.replace('Group code ', '')

  const b = await createProfile(browser, nameB)
  await b.getByRole('dialog', { name: 'Join or start a group' }).getByRole('button', { name: 'Join with a code' }).click()
  await b.getByLabel('Group code').fill(code)
  await b.getByRole('button', { name: 'Join group' }).click()
  await expect(b.getByText(prefix).first()).toBeVisible()

  // --- Set up a singles match (A's device pulls B in) ----------------------
  await expect(async () => {
    await a.goto('/matches/new/pick')
    await expect(a.getByRole('button', { name: nameB })).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 45_000 })
  await a.getByRole('radio', { name: /singles/i }).click()
  await a.getByRole('button', { name: '11', exact: true }).click()
  await a.getByRole('button', { name: nameA }).click()
  await a.getByRole('button', { name: nameB }).click()
  await a.getByRole('button', { name: 'Start match' }).click()
  await a.waitForURL('**/score')
  const matchId = a.url().split('/matches/')[1]!.split('/')[0]!

  // --- Offline: the whole game, one undo ------------------------------------
  await a.context().setOffline(true)
  const rallyA = a.getByRole('button', { name: /^Rally won by Team A/ })
  const call = a.getByLabel(/^Score call /)
  const start = (await call.getAttribute('aria-label'))!
  await rallyA.click()
  await expect(call).not.toHaveAttribute('aria-label', start)
  await a.getByRole('button', { name: 'Undo' }).click()
  await expect(call).toHaveAttribute('aria-label', start)
  // Tap A until the game is decided; after each tap wait for the score call to change
  // so the next check sees the rendered state.
  for (let i = 0; i < 40 && (await rallyA.isEnabled()); i++) {
    const before = await call.getAttribute('aria-label')
    await rallyA.click()
    await expect(call).not.toHaveAttribute('aria-label', before!)
  }
  await a.getByRole('button', { name: 'Finish match' }).click()
  await a.getByRole('button', { name: 'Finish', exact: true }).click()
  await a.waitForURL(`**/matches/${matchId}`)

  // --- Reload while offline: still there -------------------------------------
  await a.reload()
  await expect(a.getByText('11').first()).toBeVisible()
  await expect(a.getByText(nameA, { exact: false }).first()).toBeVisible()
  await expect(a.getByText(/Offline · \d+ changes? waiting/)).toBeVisible()

  // --- Online: syncs once ------------------------------------------------------
  await a.context().setOffline(false)
  await expect(a.getByText(/Synced just now/)).toBeVisible({ timeout: 60_000 })

  const db = adminClient()
  const local = await localEvents(a, matchId)
  const { data: remote } = await db.from('match_events').select('event_id').eq('match_id', matchId)
  const remoteIds = (remote ?? []).map((e) => e.event_id as string)
  expect(new Set(remoteIds).size).toBe(remoteIds.length) // no duplicates
  expect(remoteIds.sort()).toEqual([...local].sort()) // every local event, once

  const { data: m } = await db.from('matches').select('status, winner, score_a, score_b').eq('id', matchId).single()
  expect(m).toEqual({ status: 'completed', winner: 'A', score_a: 11, score_b: 0 })

  // --- Rankings update (the app asks for a recompute after the upload) -------
  const [idA, idB] = ids
  await expect(async () => {
    const { data: r } = await db.from('player_ratings').select('player_id, rating').in('player_id', [idA!, idB!])
    const by = Object.fromEntries((r ?? []).map((x) => [x.player_id, x.rating]))
    expect([by[idA!], by[idB!]]).toEqual([1016, 984])
  }).toPass({ timeout: 30_000 })
  await a.goto('/rankings')
  const rows = a.getByRole('listitem').filter({ hasText: prefix })
  await expect(rows.first()).toContainText(nameA)
})
