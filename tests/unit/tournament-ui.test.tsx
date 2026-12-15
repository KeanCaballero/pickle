import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { demoTournaments } from '../../src/app/tournamentStore'
import { Route, Routes } from 'react-router-dom'
import { TournamentPage } from '../../src/pages/TournamentPage'
import type { TournamentStore } from '../../src/app/tournamentStore'
import { SessionProvider } from '../../src/app/session'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup } from '../../src/db/repo'
import { db } from '../../src/db/schema'
import { newTournament, startTournament, withdraw, type TournamentState } from '../../src/domain/tournament'

const id: Record<string, string> = {}
const NAMES = ['Kean', 'Mariel', 'Mark', 'Jay', 'Sam']
let groupId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of NAMES) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })).id
  for (const n of NAMES.slice(1)) await joinLocalGroup(db, groupId, id[n]!)
  localStorage.setItem('pickle.session.player_id', id.Kean!)
})

const TournamentRoute = ({ store }: { store: TournamentStore }) => (
  <SessionProvider><Routes><Route path="/tournaments/:id" element={<TournamentPage store={store} />} /></Routes></SessionProvider>
)

const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

function setStatus(tid: string, status: string) {
  const all = JSON.parse(localStorage.getItem('pickle.tournaments')!)
  all[tid] = { ...all[tid], status }
  localStorage.setItem('pickle.tournaments', JSON.stringify(all))
}

async function seed(extra: Partial<TournamentState> = {}) {
  const state = { ...newTournament({ name: 'Winter Cup', startsAt: '2026-12-12T01:00:00.000Z', format: 'round_robin', matchFormat: 'singles', target: 11, courts: 2 }), ...extra }
  const r = await demoTournaments.create(groupId, state)
  if (!r.ok) throw new Error(r.error)
  return r.id
}

describe('Tournaments', () => {
  it('anyone in the group creates one from the group page and lands on it', async () => {
    const user = userEvent.setup()
    open(`/groups/${groupId}`)
    await user.click(await screen.findByRole('tab', { name: 'Tournaments' }))
    await user.click(await screen.findByRole('link', { name: /New tournament/ }))
    await user.type(await screen.findByLabelText('Name'), 'Winter Cup')
    await user.click(screen.getByRole('radio', { name: /Single elimination/ }))
    await user.click(screen.getByRole('button', { name: 'Create tournament' }))
    expect(await screen.findByRole('heading', { name: 'Winter Cup' })).toBeInTheDocument()
    expect(screen.getByText(/Single elimination · Doubles · to 11 · 2 courts/)).toBeInTheDocument()
    expect(await screen.findByText(/Run by Kean \(you\)/)).toBeInTheDocument()
  })

  it('the group lists its tournaments with a status chip (M9 Part 4)', async () => {
    const user = userEvent.setup()
    await seed({ name: 'Spring Open' })
    open(`/groups/${groupId}`)
    await user.click(await screen.findByRole('tab', { name: 'Tournaments' }))
    const list = await screen.findByRole('list', { name: 'Tournaments' })
    const row = within(list).getByRole('link', { name: /Spring Open/ })
    expect(within(row).getByRole('img', { name: 'Sign-up open' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /New tournament/ })).toHaveAttribute('href', `/groups/${groupId}/tournaments/new`)
  })

  it('doubles: sign up as a pair with a partner, then leave', async () => {
    const user = userEvent.setup()
    const tid = await seed({ matchFormat: 'doubles' })
    open(`/tournaments/${tid}`)
    await screen.findByRole('option', { name: 'Mariel' })
    await user.selectOptions(screen.getByLabelText('Your partner'), id.Mariel!)
    await user.click(screen.getByRole('button', { name: 'Sign up as a pair' }))
    const signup = await screen.findByRole('region', { name: 'Sign-up' })
    expect(await within(signup).findByText(/Kean & Mariel|Mariel & Kean/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Leave the tournament' }))
    expect(await screen.findByText(/No teams yet/)).toBeInTheDocument()
  })

  it('needs 4 teams before the organizer can start', async () => {
    const tid = await seed({ teams: NAMES.slice(0, 3).map((n) => ({ id: id[n]!, players: [id[n]!] })) })
    open(`/tournaments/${tid}`)
    expect(await screen.findByRole('button', { name: 'Start the tournament' })).toBeDisabled()
    expect(screen.getByText('Needs at least 4 teams.')).toBeInTheDocument()
  })

  it('round robin: start, games are called to courts, results fill the table, the champion is crowned', async () => {
    const user = userEvent.setup()
    const four = NAMES.slice(0, 4)
    const tid = await seed({ teams: four.map((n) => ({ id: id[n]!, players: [id[n]!] })) })
    open(`/tournaments/${tid}`)
    await user.click(await screen.findByRole('button', { name: 'Start the tournament' }))

    // Two courts, four teams: two games called at once, each a real match on this phone.
    const court = await screen.findByRole('region', { name: 'On court' })
    await within(court).findByText('Court 2')
    expect(within(court).getByText('Court 1')).toBeInTheDocument()

    // Play every game as it is called: the higher seed in the list (A) always wins 11–5.
    for (let played = 0; played < 6;) {
      const live = await waitFor(async () => {
        const m = await db.matches.where('status').equals('active').toArray()
        expect(m.length).toBeGreaterThan(0)
        return m
      }, { timeout: 3000 })
      for (const m of live) {
        await enterFinalScore(db, m.id, id.Kean!, { A: 11, B: 5 })
        played++
      }
    }

    const banner = await screen.findByRole('region', { name: 'Champions' }, { timeout: 3000 })
    expect(banner).toHaveTextContent(/[A-Z]/)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    const table = screen.getByRole('list', { name: 'Standings' })
    expect(within(table).getAllByRole('listitem')).toHaveLength(4)
    expect(within(table).getAllByRole('listitem')[0]).toHaveTextContent(/1.*3–0.*\+/)
    const saved = await demoTournaments.load(tid)
    expect(saved).toMatchObject({ status: 'done' })
    expect(saved && saved !== 'offline' && saved.championPlayers).toHaveLength(1)
    expect(await db.matches.count()).toBe(6)
  })

  it('a knockout bracket sits in its own scrollable, focusable box (M9 Part 4)', async () => {
    const four = NAMES.slice(0, 4)
    const tid = await seed(startTournament({ ...newTournament({ name: 'Cup', startsAt: '2026-12-12T01:00:00.000Z', format: 'single_elim', matchFormat: 'singles', target: 11, courts: 2 }), teams: four.map((n) => ({ id: id[n]!, players: [id[n]!] })) }))
    setStatus(tid, 'live')
    open(`/tournaments/${tid}`)
    const bracket = await screen.findByRole('region', { name: 'Bracket' }, { timeout: 30_000 })
    expect(bracket).toHaveAttribute('tabindex', '0')
    expect(within(bracket).getByRole('heading', { name: 'Final' })).toBeInTheDocument()
  })

  it('double elimination (M14): offered when creating, with no 3rd place match option', async () => {
    const user = userEvent.setup()
    open(`/groups/${groupId}/tournaments/new`)
    const radio = await screen.findByRole('radio', { name: /Double elimination/ }, { timeout: 30_000 })
    expect(radio).toHaveTextContent('Lose twice and you’re out.')
    await user.click(radio)
    expect(screen.queryByRole('checkbox', { name: /3rd place/ })).not.toBeInTheDocument()
  })

  it('double elimination (M14): the bracket shows winners, losers and the grand final', async () => {
    const four = NAMES.slice(0, 4)
    const tid = await seed(startTournament({ ...newTournament({ name: 'Cup', startsAt: '2026-12-12T01:00:00.000Z', format: 'double_elim', matchFormat: 'singles', target: 11, courts: 2 }), teams: four.map((n) => ({ id: id[n]!, players: [id[n]!] })) }))
    setStatus(tid, 'live')
    open(`/tournaments/${tid}`)
    const bracket = within(await screen.findByRole('region', { name: 'Bracket' }, { timeout: 30_000 }))
    for (const h of ['Winners round 1', 'Winners final', 'Losers round 1', 'Losers final', 'Grand final']) {
      expect(bracket.getByRole('heading', { name: h })).toBeInTheDocument()
    }
  })

  it('a coin-flip tie is labelled, and the page has a kit header (M9 Part 4)', async () => {
    const four = NAMES.slice(0, 4)
    const started = startTournament({ ...newTournament({ name: 'Flip Cup', startsAt: '2026-12-12T01:00:00.000Z', format: 'round_robin', matchFormat: 'singles', target: 11, courts: 1 }), teams: four.map((n) => ({ id: id[n]!, players: [id[n]!] })) })
    const tid = await seed(withdraw(withdraw(started, id.Jay!), id.Mark!))
    setStatus(tid, 'live')
    open(`/tournaments/${tid}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Flip Cup' }, { timeout: 30_000 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Group' })).toHaveAttribute('href', `/groups/${groupId}`)
    expect(within(screen.getByRole('list', { name: 'Standings' })).getAllByRole('img', { name: 'Placed by a coin flip' }).length).toBeGreaterThan(0)
  })

  it('if the organizer can’t save the court calls, no matches are created and it says why', async () => {
    const four = NAMES.slice(0, 4)
    const tid = await seed(startTournament({ ...newTournament({ name: 'Winter Cup', startsAt: '2026-12-12T01:00:00.000Z', format: 'round_robin', matchFormat: 'singles', target: 11, courts: 2 }), teams: four.map((n) => ({ id: id[n]!, players: [id[n]!] })) }))
    const all = JSON.parse(localStorage.getItem('pickle.tournaments')!)
    all[tid] = { ...all[tid], status: 'live' }
    localStorage.setItem('pickle.tournaments', JSON.stringify(all))
    const offline: TournamentStore = { ...demoTournaments, save: async () => 'offline' }
    render(<MemoryRouter initialEntries={[`/tournaments/${tid}`]}><TournamentRoute store={offline} /></MemoryRouter>)
    expect(await screen.findByText(/You're offline/)).toBeInTheDocument()
    expect(await db.matches.count()).toBe(0)
  })

  it('a finished tournament shows in the group’s Champions and as a 🏆 badge on the winner', async () => {
    const tid = await seed()
    const all = JSON.parse(localStorage.getItem('pickle.tournaments')!)
    all[tid] = { ...all[tid], status: 'done', championPlayers: [id.Mariel!], state: { ...all[tid].state, phase: 'done' } }
    localStorage.setItem('pickle.tournaments', JSON.stringify(all))

    const user = userEvent.setup()
    const { unmount } = open(`/groups/${groupId}`)
    await user.click(await screen.findByRole('tab', { name: 'Tournaments' }))
    const champs = await screen.findByRole('region', { name: 'Champions' })
    expect(champs).toHaveTextContent(/Mariel.*Winter Cup/)
    unmount()

    open(`/players/${id.Mariel}`)
    expect(await screen.findByLabelText('1 tournament win')).toHaveTextContent('×1')
  })

  it('Home shows upcoming tournaments', async () => {
    await seed()
    open('/home')
    const card = await screen.findByRole('region', { name: 'Tournaments' })
    expect(within(card).getByText('Winter Cup')).toBeInTheDocument()
    expect(within(card).getByText('Sign-up open')).toBeInTheDocument()
  })
})
