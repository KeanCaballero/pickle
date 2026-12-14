import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
afterEach(() => vi.unstubAllGlobals())

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
const section = async (name: string) => (await screen.findByRole('heading', { name }, WAIT)).closest('section')!

describe('Me (M9 Part 3)', { timeout: 90_000 }, () => {
  it('shows my best partner and rival (moved from Home)', async () => {
    at('/me')
    const partner = await section('Best partner')
    expect(await within(partner).findByText('Mariel', {}, WAIT)).toBeInTheDocument()
    expect(within(partner).getByText('3–1')).toBeInTheDocument()
    const rival = await section('Rival')
    expect(within(rival).getByText(/mark|jay/i)).toBeInTheDocument()
  })

  it('groups the rest under More: Your games, Install app, Report a problem, no Admin for players', async () => {
    at('/me')
    const more = await screen.findByRole('list', { name: 'More' }, WAIT)
    expect(within(more).getByRole('link', { name: /your games/i })).toHaveAttribute('href', '/matches')
    expect(within(more).getByRole('link', { name: /install app/i })).toHaveAttribute('href', '/alerts')
    const report = within(more).getByRole('link', { name: /report a problem/i })
    expect(report.getAttribute('href')).toBe('https://github.com/KeanCaballero/pickle/issues/new')
    expect(within(more).queryByRole('link', { name: /admin/i })).toBeNull()
    expect(within(more).getByRole('button', { name: /switch player/i })).toBeInTheDocument()
  })

  it('hides Install app when already installed', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('standalone'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }))
    at('/me')
    const more = await screen.findByRole('list', { name: 'More' }, WAIT)
    expect(within(more).queryByText(/install app/i)).toBeNull()
  })

  it('gives How alerts work a full-size tap target', async () => {
    at('/me')
    expect(await screen.findByRole('link', { name: 'How alerts work' }, WAIT)).toHaveClass('min-h-11')
  })

  it('sends my own player page to Me', async () => {
    at(`/players/${id.Kean}`)
    expect(await screen.findByRole('list', { name: 'More' }, WAIT)).toBeInTheDocument()
  })
})
