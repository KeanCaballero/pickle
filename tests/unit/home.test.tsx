import { render, screen, within } from '@testing-library/react'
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

describe('Home dashboard', () => {
  it('shows games, win rate, streak, best partner and top rival from real matches', async () => {
    render(<MemoryRouter initialEntries={['/home']}><AppRoutes /></MemoryRouter>)
    const stats = await screen.findByRole('region', { name: /your game/i })
    expect(within(stats).getByText('4')).toBeInTheDocument() // games
    expect(within(stats).getByText('75%')).toBeInTheDocument()
    expect(await within(stats).findByText(/mariel/i)).toBeInTheDocument() // best partner (3+ games)
    expect(within(stats).getByText(/top rival/i)).toBeInTheDocument()
    expect(within(stats).getByText('L1')).toBeInTheDocument() // current streak: the last game was a loss
  })
})
