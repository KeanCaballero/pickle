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
  for (const n of ['Kean', 'Mariel', 'Mark', 'Jay']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  const g = await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })
  for (const n of ['Mariel', 'Mark', 'Jay']) await joinLocalGroup(db, g.id, id[n]!)
  for (const [a, b] of [[11, 5], [11, 9], [13, 11], [6, 11]] as const) {
    const m = await startMatch(db, { group_id: g.id, scorer_id: id.Kean!, format: 'doubles', target_points: 11, win_by: 2, teams: { A: [id.Kean!, id.Mariel!], B: [id.Mark!, id.Jay!] } })
    await new Promise((r) => setTimeout(r, 2))
    await enterFinalScore(db, m.id, id.Kean!, { A: a, B: b })
  }
  localStorage.setItem(SESSION_KEY, id.Kean!)
})

const rows = async () => within(await screen.findByRole('list', { name: 'Your games' }, WAIT)).getAllByRole('listitem')

describe('Your games (M9 Part 3)', { timeout: 90_000 }, () => {
  it('lists my games, searches by player and clears the filters', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/matches']}><AppRoutes /></MemoryRouter>)
    expect(await rows()).toHaveLength(4)
    await user.type(screen.getByLabelText('Search by player'), 'zed')
    expect(await screen.findByText('No games match')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await rows()).toHaveLength(4)
    expect(screen.getByLabelText('Search by player')).toHaveValue('')
  })

  it('filters to losses', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/matches']}><AppRoutes /></MemoryRouter>)
    await rows()
    await user.click(within(screen.getByRole('radiogroup', { name: 'Result' })).getByRole('radio', { name: 'Lost' }))
    const left = await rows()
    expect(left).toHaveLength(1)
    expect(within(left[0]!).getByText(/lost to mark & jay/i)).toBeInTheDocument()
  })

  it('offers four date ranges, and Custom asks for From and To', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/matches']}><AppRoutes /></MemoryRouter>)
    await rows()
    const dates = screen.getByRole('radiogroup', { name: 'Dates' })
    expect(within(dates).getAllByRole('radio')).toHaveLength(4)
    await user.click(within(dates).getByRole('radio', { name: 'Custom' }))
    expect(screen.getByLabelText('From')).toHaveAttribute('type', 'date')
    expect(screen.getByLabelText('To')).toHaveAttribute('type', 'date')
  })
})
