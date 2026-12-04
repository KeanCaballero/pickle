import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { appendEvent, createLocalGroup, createLocalPlayer, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db, type PlayerRow } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
let p: Record<string, PlayerRow> = {}
let gid = ''

async function seedPlayers() {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  p = {}
  for (const name of ['Kean', 'Alex', 'Mark', 'Jay', 'Zoe']) {
    p[name] = await createLocalPlayer(db, { display_name: name, avatar: '🥒', pin: '123456' })
  }
  const g = await createLocalGroup(db, { name: 'Crew', created_by: p.Kean!.id })
  gid = g.id
  for (const name of ['Alex', 'Mark', 'Jay', 'Zoe']) await joinLocalGroup(db, gid, p[name]!.id)
  localStorage.setItem(SESSION_KEY, p.Kean!.id)
}

/** Kean + Alex beat Mark + Jay 2–0 (game to 2, win by 2). */
async function playDoubles() {
  const m = await startMatch(db, {
    group_id: gid, scorer_id: p.Kean!.id, format: 'doubles', target_points: 2, win_by: 2,
    teams: { A: [p.Kean!.id, p.Alex!.id], B: [p.Mark!.id, p.Jay!.id] },
  })
  for (let i = 0; i < 2; i++) await appendEvent(db, m.id, p.Kean!.id, { type: 'RALLY_WON', data: { team: 'A' } })
  expect(await appendEvent(db, m.id, p.Kean!.id, { type: 'MATCH_FINISHED', data: {} })).not.toBeNull()
  return m
}

const at = (path: string) =>
  render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

beforeEach(seedPlayers)

describe('Rankings', () => {
  it('shows an empty state before any match finishes', async () => {
    at('/rankings')
    expect(await screen.findByText(/no one is ranked yet/i)).toBeInTheDocument()
  })

  it('ranks players by PickleRank and lists the unranked', async () => {
    await playDoubles()
    at('/rankings')
    expect(await screen.findByText('4 ranked')).toBeInTheDocument()
    expect(screen.getAllByLabelText('PickleRank 1016')).toHaveLength(2)
    expect(screen.getAllByLabelText('PickleRank 984')).toHaveLength(2)
    const links = screen.getAllByRole('link').map((a) => a.textContent ?? '')
    const firstLoser = links.findIndex((t) => /mark|jay/i.test(t))
    const lastWinner = Math.max(...links.map((t, i) => (/kean|alex/i.test(t) && /1016/.test(t) ? i : -1)))
    expect(lastWinner).toBeLessThan(firstLoser)
    const unranked = screen.getByRole('heading', { name: /not ranked yet/i }).parentElement!
    expect(within(unranked).getByText('Zoe')).toBeInTheDocument()
  })
})

describe('Player profile', () => {
  it('shows rating, record and rating change per match', async () => {
    await playDoubles()
    at(`/players/${p.Alex!.id}`)
    expect(await screen.findByRole('heading', { name: 'Alex' })).toBeInTheDocument()
    expect(screen.getByText(/#1 · PickleRank/)).toBeInTheDocument()
    expect(screen.getByText('1016')).toBeInTheDocument()
    expect(screen.getByText('1–0')).toBeInTheDocument()
    const history = screen.getByRole('heading', { name: /match history/i }).parentElement!
    expect(within(history).getByText('+16')).toBeInTheDocument()
    expect(within(history).getByText(/vs mark \+ jay/i)).toBeInTheDocument()
  })

  it('shows an empty history for a player with no games', async () => {
    at(`/players/${p.Zoe!.id}`)
    expect(await screen.findByText(/no finished matches yet/i)).toBeInTheDocument()
    expect(screen.getByText(/not ranked yet/i)).toBeInTheDocument()
  })
})

describe('Match detail', () => {
  it('shows each player’s rating change once the match is final', async () => {
    const m = await playDoubles()
    at(`/matches/${m.id}`)
    expect(await screen.findAllByLabelText('PickleRank up 16')).toHaveLength(2)
    expect(screen.getAllByLabelText('PickleRank down 16')).toHaveLength(2)
  })
})

describe('Players list', () => {
  it('shows each player’s rating and record', async () => {
    await playDoubles()
    at('/players')
    const zoe = (await screen.findByText('Zoe')).closest('a')!
    expect(within(zoe).getByText('No games yet')).toBeInTheDocument()
    expect(within(zoe).getByText('1000')).toBeInTheDocument()
    const jay = screen.getByText('Jay').closest('a')!
    expect(within(jay).getByText('0–1')).toBeInTheDocument()
    expect(within(jay).getByText('984')).toBeInTheDocument()
  })
})
