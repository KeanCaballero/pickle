import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
const NAMES = ['Kean', 'Alex', 'Mark', 'Jay', 'Sam', 'Lea']
let ids: Record<string, string> = {}

async function seed() {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  ids = {}
  for (const name of NAMES) ids[name] = (await createLocalPlayer(db, { display_name: name, avatar: '🥒', pin: '123456' })).id
  const g = await createLocalGroup(db, { name: 'Crew', created_by: ids.Kean! })
  for (const n of NAMES.slice(1)) await joinLocalGroup(db, g.id, ids[n]!)
  localStorage.setItem(SESSION_KEY, ids.Kean!)
}

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )

beforeEach(seed)

/** Names shown on a court card or the waiting line. */
const namesIn = (el: HTMLElement) => NAMES.filter((n) => within(el).queryByText(n.toUpperCase()) || within(el).queryByText(n))

async function spin(user: ReturnType<typeof userEvent.setup>) {
  at('/matches/new')
  await user.click(await screen.findByRole('button', { name: /everyone/i }))
  await user.click(screen.getByRole('button', { name: /spin/i }))
  return courtWithNames()
}

/** Court 1 once its players' names have loaded. */
async function courtWithNames() {
  const court = await screen.findByRole('region', { name: 'Court 1' })
  await waitFor(() => expect(namesIn(court)).toHaveLength(4))
  return court
}

describe('Pickle Roulette', () => {
  it('spins 6 players onto one doubles court with 2 sitting out; everyone shown once', async () => {
    const user = userEvent.setup()
    const court = await spin(user)
    const line = screen.getByRole('region', { name: /sitting out/i })
    expect(namesIn(court)).toHaveLength(4)
    expect(namesIn(line)).toHaveLength(2)
    expect([...namesIn(court), ...namesIn(line)].sort()).toEqual([...NAMES].sort())
  })

  it('starting a court keeps you on the courts screen; the next match brings in who sat out', async () => {
    const user = userEvent.setup()
    const court = await spin(user)
    const satOut = namesIn(screen.getByRole('region', { name: /sitting out/i }))
    await user.click(within(court).getByRole('button', { name: /start/i }))
    expect(await within(court).findByText(/live/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /today's courts/i })).toBeInTheDocument()

    const match = (await db.matches.toArray())[0]!
    expect(match.group_id).toBeTruthy()
    await enterFinalScore(db, match.id, ids.Kean!, { A: 11, B: 6 })
    await user.click(await within(court).findByRole('button', { name: /next match/i }))
    const now = namesIn(screen.getByRole('region', { name: 'Court 1' }))
    for (const n of satOut) expect(now).toContain(n)
  })

  it('the session survives a reload', async () => {
    const user = userEvent.setup()
    const court = await spin(user)
    const before = namesIn(court)
    document.body.innerHTML = ''
    at('/matches/new')
    expect(namesIn(await courtWithNames()).sort()).toEqual(before.sort())
  })

  it('end session goes back to setup', async () => {
    const user = userEvent.setup()
    await spin(user)
    await user.click(screen.getByRole('button', { name: /end session/i }))
    await user.click(await screen.findByRole('button', { name: /^end$/i }))
    expect(await screen.findByRole('button', { name: /spin/i })).toBeInTheDocument()
  })

  it('links to picking teams by hand', async () => {
    const user = userEvent.setup()
    at('/matches/new')
    await user.click(await screen.findByRole('link', { name: /pick teams myself/i }))
    expect(await screen.findByRole('heading', { name: /pick teams/i })).toBeInTheDocument()
  })
})

describe('scoring a court', () => {
  async function startedMatch() {
    const user = userEvent.setup()
    const court = await spin(user)
    await user.click(within(court).getByRole('button', { name: /start/i }))
    await within(court).findByText(/live/i)
    return { user, match: (await db.matches.toArray())[0]! }
  }

  it('the organizer can enter the final score', async () => {
    const { user, match } = await startedMatch()
    document.body.innerHTML = ''
    at(`/matches/${match.id}`)
    await user.click(await screen.findByRole('button', { name: /enter final score/i }))
    await user.clear(screen.getByLabelText('Team A score'))
    await user.type(screen.getByLabelText('Team A score'), '9')
    await user.clear(screen.getByLabelText('Team B score'))
    await user.type(screen.getByLabelText('Team B score'), '11')
    await user.click(screen.getByRole('button', { name: /save final score/i }))
    expect(await screen.findByText(/winner/i)).toBeInTheDocument()
    expect(await db.matches.get(match.id)).toMatchObject({ status: 'completed', winner: 'B', score_a: 9, score_b: 11 })
  })

  it('a final score that cannot end the game is refused with a reason', async () => {
    const { user, match } = await startedMatch()
    document.body.innerHTML = ''
    at(`/matches/${match.id}`)
    await user.click(await screen.findByRole('button', { name: /enter final score/i }))
    await user.clear(screen.getByLabelText('Team A score'))
    await user.type(screen.getByLabelText('Team A score'), '11')
    await user.clear(screen.getByLabelText('Team B score'))
    await user.type(screen.getByLabelText('Team B score'), '10')
    await user.click(screen.getByRole('button', { name: /save final score/i }))
    expect(await screen.findByText(/win by 2/i)).toBeInTheDocument()
    expect((await db.matches.get(match.id))!.status).toBe('active')
  })

  it('a player on that court can take over scoring', async () => {
    const { user, match } = await startedMatch()
    const onCourt = (await db.match_players.where('match_id').equals(match.id).toArray()).find((r) => r.player_id !== ids.Kean)!
    localStorage.setItem(SESSION_KEY, onCourt.player_id)
    document.body.innerHTML = ''
    at(`/matches/${match.id}`)
    await user.click(await screen.findByRole('button', { name: /score this match/i }))
    expect(await screen.findByLabelText(/^Score call /)).toBeInTheDocument()
    expect((await db.matches.get(match.id))!.scorer_id).toBe(onCourt.player_id)
  })
})

describe('stale session', () => {
  it("a session for a group you've left is dropped and setup shows", async () => {
    localStorage.setItem('pickle.roulette', JSON.stringify({ groupId: 'gone', target: 11, session: { format: 'doubles', mode: 'random', courts: [], queue: [], leaving: [], started: false } }))
    at('/matches/new')
    expect(await screen.findByRole('button', { name: /spin/i })).toBeInTheDocument()
    expect(localStorage.getItem('pickle.roulette')).toBeNull()
  })
})
