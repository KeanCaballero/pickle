import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { demoGames } from '../../src/app/gameStore'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
const NAMES = ['Kean', 'Alex', 'Mark', 'Jay', 'Sam', 'Lea']
let ids: Record<string, string> = {}
let gid = ''

async function seed() {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  ids = {}
  for (const name of NAMES) ids[name] = (await createLocalPlayer(db, { display_name: name, avatar: '🥒', pin: '123456' })).id
  const g = await createLocalGroup(db, { name: 'Crew', created_by: ids.Kean! })
  for (const n of NAMES.slice(1)) await joinLocalGroup(db, g.id, ids[n]!)
  gid = g.id
  localStorage.setItem(SESSION_KEY, ids.Kean!)
}

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )

beforeEach(seed)

/** The page chunk and the group's members load slowly on a busy machine. */
const SLOW = { timeout: 20_000 }

/** Names shown on a court card or the waiting line. */
const namesIn = (el: HTMLElement) => NAMES.filter((n) => within(el).queryByText(n.toUpperCase()) || within(el).queryByText(n))

async function spin(user: ReturnType<typeof userEvent.setup>) {
  at('/play')
  await user.click(await screen.findByRole('button', { name: /everyone/i }, SLOW))
  await user.click(screen.getByRole('button', { name: /spin/i }))
  return courtWithNames()
}

/** Court 1 once its players' names have loaded. */
async function courtWithNames() {
  const court = await screen.findByRole('region', { name: 'Court 1' }, SLOW)
  await waitFor(() => expect(namesIn(court)).toHaveLength(4), SLOW)
  return court
}

describe('Pickle Roulette', { timeout: 60_000 }, () => {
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
    at('/play')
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
    at('/play')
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

describe('shared with the group', () => {
  /** Kean spins; then the test continues as `who` on the same board. */
  async function spinThenBe(who: string) {
    const user = userEvent.setup()
    const court = await spin(user)
    const players = namesIn(court)
    document.body.innerHTML = ''
    localStorage.setItem(SESSION_KEY, ids[who]!)
    at('/play')
    return { user, players, court: await courtWithNames() }
  }

  it('another member sees the same board, with who organizes it', async () => {
    const before = namesIn(await spin(userEvent.setup()))
    document.body.innerHTML = ''
    localStorage.setItem(SESSION_KEY, ids.Alex!)
    at('/play')
    expect(namesIn(await courtWithNames()).sort()).toEqual(before.sort())
    expect(screen.getByText(/organizer: kean/i)).toBeInTheDocument()
  })

  it('a member cannot reshuffle or end the session', async () => {
    await spinThenBe('Alex')
    expect(screen.queryByRole('button', { name: /re-shuffle/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /end session/i })).toBeNull()
  })

  it('a member on a court can start it; one sitting out cannot, and sees their place in line', async () => {
    const user = userEvent.setup()
    const court = await spin(user)
    const playing = NAMES.find((n) => n !== 'Kean' && namesIn(court).includes(n))!
    const waiting = NAMES.find((n) => n !== 'Kean' && !namesIn(court).includes(n))!

    document.body.innerHTML = ''
    localStorage.setItem(SESSION_KEY, ids[waiting]!)
    at('/play')
    const c1 = await courtWithNames()
    expect(within(c1).queryByRole('button', { name: /start/i })).toBeNull()
    expect(screen.getByText(/in line/i)).toBeInTheDocument()

    document.body.innerHTML = ''
    localStorage.setItem(SESSION_KEY, ids[playing]!)
    at('/play')
    const c2 = await courtWithNames()
    expect(screen.getByText(/you're on court 1/i)).toBeInTheDocument()
    await user.click(within(c2).getByRole('button', { name: /start/i }))
    expect(await within(c2).findByText(/live/i)).toBeInTheDocument()
  })

  it("someone not playing today taps I'm here and joins the line", async () => {
    const user = userEvent.setup()
    // spin with only 4 so Lea is not in the session
    at('/play')
    for (const n of ['Kean', 'Alex', 'Mark', 'Jay']) await user.click(await screen.findByRole('button', { name: new RegExp(n, 'i') }))
    await user.click(screen.getByRole('button', { name: /spin/i }))
    await courtWithNames()
    document.body.innerHTML = ''
    localStorage.setItem(SESSION_KEY, ids.Lea!)
    at('/play')
    await user.click(await screen.findByRole('button', { name: /i'm here/i }))
    const line = await screen.findByRole('region', { name: /sitting out/i })
    await waitFor(() => expect(namesIn(line)).toContain('Lea'))
  })

  it('the organizer hands over; the new organizer can end the session', async () => {
    const user = userEvent.setup()
    await spin(user)
    await user.click(screen.getByRole('button', { name: /make someone organizer/i }))
    await user.click(await screen.findByRole('button', { name: /^alex$/i }))
    expect(await screen.findByText(/organizer: alex/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /end session/i })).toBeNull()

    document.body.innerHTML = ''
    localStorage.setItem(SESSION_KEY, ids.Alex!)
    at('/play')
    expect(await screen.findByRole('button', { name: /end session/i })).toBeInTheDocument()
  })
})

describe('remembered group', () => {
  it("a remembered group you've since left falls back to your first group and shows setup", async () => {
    localStorage.setItem('pickle.last-group', 'gone')
    at('/play')
    expect(await screen.findByRole('button', { name: /spin/i })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /^alex$/i })).toBeInTheDocument()
  })
})

describe('organizer takes over a court', () => {
  it('the organizer, not playing, can take over a match a player started', async () => {
    const user = userEvent.setup()
    at('/play')
    for (const n of ['Alex', 'Mark', 'Jay', 'Sam']) await user.click(await screen.findByRole('button', { name: new RegExp(`^${n}$`, 'i') }))
    await user.click(screen.getByRole('button', { name: /spin/i }))
    await courtWithNames()

    document.body.innerHTML = ''
    localStorage.setItem(SESSION_KEY, ids.Alex!)
    at('/play')
    await user.click(within(await courtWithNames()).getByRole('button', { name: /start/i }))
    await waitFor(async () => expect(await db.matches.count()).toBe(1))
    const match = (await db.matches.toArray())[0]!
    expect(match.scorer_id).toBe(ids.Alex)

    document.body.innerHTML = ''
    localStorage.setItem(SESSION_KEY, ids.Kean!)
    at(`/matches/${match.id}`)
    await user.click(await screen.findByRole('button', { name: /score this match/i }))
    await waitFor(async () => expect((await db.matches.get(match.id))!.scorer_id).toBe(ids.Kean))
  })
})

describe('Roulette setup (M9 Part 2)', { timeout: 60_000 }, () => {
  it('Spin waits in the action bar with the reason until enough players are picked', async () => {
    const user = userEvent.setup()
    at('/play')
    const spinBtn = await screen.findByRole('button', { name: /^spin/i }, SLOW)
    expect(spinBtn).toBeDisabled()
    expect(screen.getByText('Pick at least 4 players')).toBeInTheDocument()
    for (const n of ['Kean', 'Alex', 'Mark', 'Jay']) await user.click(await screen.findByRole('button', { name: n }, SLOW))
    const ready = screen.getByRole('button', { name: 'Spin · 4 picked' })
    expect(ready).toBeEnabled()
    expect(screen.queryByText('Pick at least 4 players')).toBeNull()
  })

  it('play-to points are one radio group', async () => {
    const user = userEvent.setup()
    at('/play')
    const group = await screen.findByRole('radiogroup', { name: 'Play to' }, SLOW)
    expect(within(group).getAllByRole('radio')).toHaveLength(3)
    await user.click(within(group).getByRole('radio', { name: '15' }))
    expect(within(group).getByRole('radio', { name: '15' })).toBeChecked()
  })

  it('Pick teams says why Start match is disabled', async () => {
    at('/play/pick')
    const start = await screen.findByRole('button', { name: /start match/i }, SLOW)
    expect(start).toBeDisabled()
    expect(screen.getByText('Pick 2 players for each side')).toBeInTheDocument()
  })
})

describe('Roulette with two groups (M9 Part 2)', { timeout: 60_000 }, () => {
  it('the group picker stays while a courts board is open, so you can switch groups', async () => {
    const user = userEvent.setup()
    await createLocalGroup(db, { name: 'Tuesday', created_by: ids.Kean! })
    await spin(user)
    expect(screen.getByRole('combobox', { name: 'Which group?' })).toBeInTheDocument()
  })
})

describe('Roulette controls (M10 Part 2)', { timeout: 60_000 }, () => {
  const line = () => screen.getByRole('region', { name: /sitting out/i })
  /** Names in the waiting line, front first. */
  const lineOrder = () => within(line()).getAllByRole('listitem').map((li) => NAMES.find((n) => li.textContent?.includes(n))!)

  it('the organizer swaps a player on an unstarted court for someone waiting', async () => {
    const user = userEvent.setup()
    const court = await spin(user)
    const out = namesIn(court)[0]!
    const [first] = lineOrder()
    await user.click(within(court).getByRole('button', { name: `Swap ${out}` }))
    const sheet = await screen.findByRole('dialog', { name: `Swap ${out} for…` })
    await user.click(within(sheet).getByRole('button', { name: first! }))
    await waitFor(() => expect(namesIn(screen.getByRole('region', { name: 'Court 1' }))).toContain(first))
    expect(lineOrder()[0]).toBe(out)
  })

  it('the organizer moves a waiting player; the ends have no button past them', async () => {
    const user = userEvent.setup()
    await spin(user)
    const [a, b] = lineOrder()
    expect(within(line()).queryByRole('button', { name: `Move ${a} up` })).toBeNull()
    expect(within(line()).queryByRole('button', { name: `Move ${b} down` })).toBeNull()
    await user.click(within(line()).getByRole('button', { name: `Move ${a} down` }))
    await waitFor(() => expect(lineOrder()).toEqual([b, a]))
  })

  it('no swaps once a court has started', async () => {
    const user = userEvent.setup()
    const court = await spin(user)
    await user.click(within(court).getByRole('button', { name: /start/i }))
    await within(court).findByText(/live/i)
    expect(within(court).queryByRole('button', { name: /^swap /i })).toBeNull()
  })

  it('a waiting member sits out a round and goes to the back; they see no swap or move buttons', async () => {
    const user = userEvent.setup()
    await spin(user)
    // Put a member (not Kean) at the front of the line.
    const member = lineOrder().find((n) => n !== 'Kean')!
    if (lineOrder()[0] !== member) await user.click(within(line()).getByRole('button', { name: `Move ${member} up` }))
    await waitFor(() => expect(lineOrder()[0]).toBe(member))

    document.body.innerHTML = ''
    localStorage.setItem(SESSION_KEY, ids[member]!)
    at('/play')
    const court = await courtWithNames()
    expect(within(court).queryByRole('button', { name: /^swap /i })).toBeNull()
    expect(within(line()).queryByRole('button', { name: /^move /i })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Sit out a round' }))
    await waitFor(() => expect(lineOrder().at(-1)).toBe(member))
    expect(screen.queryByRole('button', { name: 'Sit out a round' })).toBeNull()
  })
})

describe('Roulette from a game (M10 Part 2)', { timeout: 60_000 }, () => {
  const picked = async () => {
    const section = await screen.findByRole('region', { name: "Who's here" }, SLOW)
    await waitFor(() => expect(within(section).getAllByRole('button', { pressed: false }).length + within(section).queryAllByRole('button', { pressed: true }).length).toBeGreaterThanOrEqual(NAMES.length), SLOW)
    return within(section).queryAllByRole('button', { pressed: true }).map((b) => b.textContent?.replace('🥒', '').trim())
  }

  it("ticks the game's Going players only: not the waitlist, maybe or no answer", async () => {
    const r = await demoGames.post({ groupId: gid, startsAt: new Date(Date.now() + 3_600_000).toISOString(), tz: 'Asia/Manila', place: 'Rizal', note: '', cap: 3 })
    if (!r.ok) throw new Error(r.error)
    const answers: [string, 'going' | 'maybe'][] = [['Kean', 'going'], ['Alex', 'going'], ['Mark', 'going'], ['Jay', 'going'], ['Sam', 'maybe']]
    for (const [n, a] of answers) {
      localStorage.setItem(SESSION_KEY, ids[n]!)
      await demoGames.answer(r.id, a)
      await new Promise((done) => setTimeout(done, 5)) // distinct answer times: the order is who said going first
    }
    localStorage.setItem(SESSION_KEY, ids.Kean!)
    at(`/play?group=${gid}&game=${r.id}`)
    await waitFor(async () => expect((await picked()).sort()).toEqual(['Alex', 'Kean', 'Mark']), SLOW)
  })

  it('a game that does not load leaves setup empty', async () => {
    at(`/play?group=${gid}&game=nope`)
    expect(await picked()).toEqual([])
  })
})
