import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
const id: Record<string, string> = {}
const WAIT = { timeout: 30_000 }

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Mariel', 'Mark', 'Jay', 'Lea']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  const g = await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })
  for (const n of ['Mariel', 'Mark', 'Jay', 'Lea']) await joinLocalGroup(db, g.id, id[n]!)
  // Kean + Mariel: a win, two wins by 2, a loss.
  for (const [a, b] of [[11, 5], [11, 9], [13, 11], [6, 11]] as const) {
    const m = await startMatch(db, { group_id: g.id, scorer_id: id.Kean!, format: 'doubles', target_points: 11, win_by: 2, teams: { A: [id.Kean!, id.Mariel!], B: [id.Mark!, id.Jay!] } })
    await new Promise((r) => setTimeout(r, 2))
    await enterFinalScore(db, m.id, id.Kean!, { A: a, B: b })
  }
  localStorage.setItem(SESSION_KEY, id.Kean!)
})

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
const achievements = async () => (await screen.findByRole('heading', { name: 'Achievements' }, WAIT)).closest('section')!
const tiles = (s: HTMLElement) => within(within(s).getByRole('list', { name: 'Badges' })).getAllByRole('listitem')

describe('Achievements (M11)', { timeout: 90_000 }, () => {
  it('Me shows how many are earned and the earned badges, newest first', async () => {
    at('/me')
    const s = await achievements()
    expect(await within(s).findByText('2 of 18', {}, WAIT)).toBeInTheDocument()
    expect(tiles(s).map((t) => t.textContent)).toEqual(['Nail-biter', 'First win'])
  })

  it('See all lists every badge with when it was earned or the progress so far', async () => {
    const user = userEvent.setup()
    at('/me')
    const s = await achievements()
    await within(s).findByText('2 of 18', {}, WAIT)
    await user.click(within(s).getByRole('button', { name: 'See all' }))
    const sheet = await screen.findByRole('dialog', { name: 'Achievements' })
    const rows = within(sheet).getAllByRole('listitem')
    expect(rows).toHaveLength(18)
    const row = (title: string) => rows.find((r) => within(r).queryByText(title))!
    expect(row('First win')).toHaveTextContent(/earned/i)
    expect(row('Perfect partner')).toHaveTextContent('3/5')
    expect(row('10 games')).toHaveTextContent('4/10')
    expect(row('Unstoppable')).toHaveTextContent(/Phoenix Overdrive/i)
  })

  it('with no games yet, the first badges show as not earned', async () => {
    localStorage.setItem(SESSION_KEY, id.Lea!)
    at('/me')
    const s = await achievements()
    expect(await within(s).findByText('0 of 18', {}, WAIT)).toBeInTheDocument()
    const t = tiles(s)
    expect(t).toHaveLength(4)
    expect(t[0]).toHaveTextContent('First win')
    expect(t[0]).toHaveTextContent(/not earned yet/i)
  })

  it("another player's page shows their badges too", async () => {
    at(`/players/${id.Mariel}`)
    const s = await achievements()
    expect(await within(s).findByText('2 of 18', {}, WAIT)).toBeInTheDocument()
  })
})
