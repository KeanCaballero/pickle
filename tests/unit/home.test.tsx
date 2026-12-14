import { render, screen, within } from '@testing-library/react'
import { computeRatings } from '../../src/domain/rating'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
const id: Record<string, string> = {}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Mariel', 'Mark', 'Jay']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  const g = await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })
  for (const n of ['Mariel', 'Mark', 'Jay']) await joinLocalGroup(db, g.id, id[n]!)
  // Kean + Mariel beat Mark + Jay three times, then lose once.
  for (const [a, b] of [[11, 5], [11, 9], [13, 11], [6, 11]] as const) {
    const m = await startMatch(db, { group_id: g.id, scorer_id: id.Kean!, format: 'doubles', target_points: 11, win_by: 2, teams: { A: [id.Kean!, id.Mariel!], B: [id.Mark!, id.Jay!] } })
    await new Promise((r) => setTimeout(r, 2))
    await enterFinalScore(db, m.id, id.Kean!, { A: a, B: b })
  }
  localStorage.setItem(SESSION_KEY, id.Kean!)
})

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
const WAIT = { timeout: 30_000 }

async function expectedRating(pid: string) {
  const [matches, roster] = await Promise.all([db.matches.toArray(), db.match_players.toArray()])
  const rated = matches.filter((m) => m.status === 'completed' && m.winner && m.finished_at).map((m) => ({
    id: m.id, finished_at: m.finished_at!, winner: m.winner!,
    teams: { A: roster.filter((r) => r.match_id === m.id && r.team === 'A').map((r) => r.player_id), B: roster.filter((r) => r.match_id === m.id && r.team === 'B').map((r) => r.player_id) },
  }))
  return computeRatings(rated).ratings.get(pid)!
}

describe('Home (M9 Part 3)', { timeout: 60_000 }, () => {
  it('shows PickleRank, rank and win rate as tiles linking to Rankings', async () => {
    at('/home')
    const tiles = await screen.findByRole('link', { name: /overall pickleRank/i }, WAIT)
    expect(tiles).toHaveAttribute('href', '/rankings')
    expect(await within(tiles).findByText(String(await expectedRating(id.Kean!)), {}, WAIT)).toBeInTheDocument()
    expect(within(tiles).getByText('75%')).toBeInTheDocument()
    expect(within(tiles).getByText('4 games')).toBeInTheDocument()
  })

  it('reads the tiles out: the link name carries the numbers, not just a label', async () => {
    at('/home')
    const tiles = await screen.findByRole('link', { name: /overall pickleRank/i }, WAIT)
    const rating = String(await expectedRating(id.Kean!))
    await within(tiles).findByText(rating, {}, WAIT)
    expect(tiles).not.toHaveAttribute('aria-label')
    expect(tiles).toHaveAccessibleName(new RegExp(`${rating}.*75%`))
  })

  it('puts New match in the header, before the tiles', async () => {
    at('/home')
    const tiles = await screen.findByRole('link', { name: /overall pickleRank/i }, WAIT)
    const add = screen.getByRole('link', { name: 'New match' })
    expect(add).toHaveAttribute('href', '/play')
    expect(add.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('a live game I score says Resume scoring; for anyone else it says Watch', async () => {
    const g = (await db.groups.toArray())[0]!
    const m = await startMatch(db, { group_id: g.id, scorer_id: id.Kean!, format: 'doubles', target_points: 11, win_by: 2, teams: { A: [id.Kean!, id.Mariel!], B: [id.Mark!, id.Jay!] } })
    const first = at('/home')
    expect(await screen.findByRole('link', { name: 'Resume scoring' }, WAIT)).toHaveAttribute('href', `/matches/${m.id}/score`)
    first.unmount()
    localStorage.setItem(SESSION_KEY, id.Mariel!)
    at('/home')
    expect(await screen.findByRole('link', { name: 'Watch' }, WAIT)).toHaveAttribute('href', `/matches/${m.id}`)
    expect(screen.queryByRole('link', { name: 'Resume scoring' })).toBeNull()
  })

  it('lists recent games from my side, with All games going to Your games', async () => {
    at('/home')
    const recent = (await screen.findByRole('heading', { name: /recent games/i }, WAIT)).closest('section')!
    expect(within(recent).getAllByRole('listitem')).toHaveLength(4)
    expect(within(recent).getAllByText(/lost to mark & jay/i)[0]).toBeInTheDocument()
    expect(within(recent).getByRole('link', { name: 'All games' })).toHaveAttribute('href', '/matches')
  })

  it('leaves best partner and rival to Me', async () => {
    at('/home')
    await screen.findByRole('heading', { name: /recent games/i }, WAIT)
    expect(screen.queryByText(/best partner/i)).toBeNull()
  })
})
