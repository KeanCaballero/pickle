import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { demoGames } from '../../src/app/gameStore'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
const id: Record<string, string> = {}
const WAIT = { timeout: 30_000 }
let groupId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Mariel', 'Mark', 'Jay', 'Lea']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })).id
  for (const n of ['Mariel', 'Mark', 'Jay', 'Lea']) await joinLocalGroup(db, groupId, id[n]!)
  // Mariel & Mark beat Jay & Lea (Kean not playing), then Kean & Mariel beat Mark & Jay.
  for (const [A, B, s] of [[['Mariel', 'Mark'], ['Jay', 'Lea'], 3], [['Kean', 'Mariel'], ['Mark', 'Jay'], 5]] as const) {
    const m = await startMatch(db, { group_id: groupId, scorer_id: id.Mariel!, format: 'doubles', target_points: 11, win_by: 2, teams: { A: A.map((n) => id[n]!), B: B.map((n) => id[n]!) } })
    await new Promise((r) => setTimeout(r, 3))
    await enterFinalScore(db, m.id, id.Mariel!, { A: 11, B: s })
  }
  // Mark posts a game Kean hasn't answered.
  localStorage.setItem(SESSION_KEY, id.Mark!)
  const r = await demoGames.post({ groupId, startsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), tz: 'Asia/Manila', place: 'Rizal courts', note: '', cap: null })
  if (!r.ok) throw new Error(r.error)
  localStorage.setItem(SESSION_KEY, id.Kean!)
})

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
const feed = async () => within(await screen.findByRole('feed', { name: 'Activity' }, WAIT))

describe('Activity (M12)', { timeout: 90_000 }, () => {
  it('All lists results, new games and who joined, newest first under day headings', async () => {
    at('/activity')
    const f = await feed()
    expect(await f.findByText('Kean & Mariel beat Mark & Jay 11–5', {}, WAIT)).toBeInTheDocument()
    expect(f.getByText('Mariel & Mark beat Jay & Lea 11–3')).toBeInTheDocument()
    expect(f.getByText('Mark posted a game')).toBeInTheDocument()
    expect(f.getByText('Lea joined Crew')).toBeInTheDocument()
    expect(f.getByRole('heading', { name: 'Today' })).toBeInTheDocument()
    const texts = f.getAllByRole('article').map((a) => a.textContent)
    expect(texts.findIndex((t) => t?.includes('posted a game'))).toBeLessThan(texts.findIndex((t) => t?.includes('beat Mark & Jay')))
  })

  it('For you keeps your games and the game waiting for your answer', async () => {
    const user = userEvent.setup()
    at('/activity')
    const f = await feed()
    await f.findByText('Lea joined Crew', {}, WAIT)
    await user.click(screen.getByRole('radio', { name: 'For you' }))
    expect(f.getByText('Kean & Mariel beat Mark & Jay 11–5')).toBeInTheDocument()
    expect(f.getByText('Mark posted a game')).toBeInTheDocument()
    expect(f.queryByText('Mariel & Mark beat Jay & Lea 11–3')).toBeNull()
    expect(f.queryByText('Lea joined Crew')).toBeNull()
  })

  it('Home shows a new-activity dot until you open Activity', async () => {
    const user = userEvent.setup()
    const { unmount } = at('/home')
    await user.click(await screen.findByRole('link', { name: 'Activity, new' }, WAIT))
    await (await feed()).findByText('Lea joined Crew', {}, WAIT)
    unmount()
    at('/home')
    expect(await screen.findByRole('link', { name: 'Activity' }, WAIT)).toBeInTheDocument()
  })
})
