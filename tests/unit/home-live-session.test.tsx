import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { demoStore } from '../../src/app/rouletteStore'
import { appendEvent, createLocalGroup, createLocalPlayer, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'
import type { Session } from '../../src/domain/roulette'

const SESSION_KEY = 'pickle.session.player_id'
const id: Record<string, string> = {}
let groupId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Alex', 'Mark', 'Jay', 'Sam', 'Lea']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })).id
  for (const n of ['Alex', 'Mark', 'Jay', 'Sam', 'Lea']) await joinLocalGroup(db, groupId, id[n]!)
  localStorage.setItem(SESSION_KEY, id.Kean!)
})

/** Kean organizes: court 1 is Kean+Alex v Mark+Jay (started, 3–1), court 2 waiting for players, Sam in line. */
async function openSession() {
  const teams = { A: [id.Kean!, id.Alex!], B: [id.Mark!, id.Jay!] }
  const m = await startMatch(db, { group_id: groupId, scorer_id: id.Kean!, format: 'doubles', target_points: 11, win_by: 2, teams, numbering: 'local' })
  for (const t of ['A', 'A', 'A', 'B', 'B', 'A'] as const) await appendEvent(db, m.id, id.Kean!, { type: 'RALLY_WON', data: { team: t } })
  const session: Session = { format: 'doubles', mode: 'random', courts: [{ teams, matchId: m.id }, { teams: null, matchId: null }], queue: [id.Sam!], leaving: [], started: true }
  await demoStore.open(groupId, { target: 11, session })
}

const home = () => render(<MemoryRouter initialEntries={['/home']}><AppRoutes /></MemoryRouter>)

describe('Home live session card', () => {
  it('shows nothing when no group has a session', async () => {
    home()
    await screen.findByText(/good (morning|afternoon|evening)/i)
    expect(screen.queryByRole('region', { name: /live session/i })).toBeNull()
  })

  it('shows the courts with live scores and where I am', async () => {
    await openSession()
    home()
    const card = await screen.findByRole('region', { name: 'Live session: Crew' })
    expect(within(card).getByText("You're on Court 1 · playing now")).toBeInTheDocument()
    expect(within(card).getByText('Court 1')).toBeInTheDocument()
    expect(await within(card).findByText('3–1')).toBeInTheDocument()
    expect(within(card).getByText(/1 in line/)).toBeInTheDocument()
  })

  it('tells someone in line their place', async () => {
    await openSession()
    localStorage.setItem(SESSION_KEY, id.Sam!)
    home()
    const card = await screen.findByRole('region', { name: 'Live session: Crew' })
    expect(within(card).getByText("You're #1 in line")).toBeInTheDocument()
  })

  it('one tap opens that group’s board', async () => {
    const user = userEvent.setup()
    await openSession()
    home()
    const card = await screen.findByRole('region', { name: 'Live session: Crew' })
    await user.click(within(card).getByRole('link', { name: /open board/i }))
    expect(await screen.findByText(/Organizer: Kean \(you\)/)).toBeInTheDocument()
  })
})
