import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'

async function seed() {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  const ps = []
  for (const name of ['Kean', 'Alex', 'Mark', 'Jay']) {
    ps.push(await createLocalPlayer(db, { display_name: name, avatar: '🥒', pin: '123456' }))
  }
  const g = await createLocalGroup(db, { name: 'Crew', created_by: ps[0]!.id })
  for (const q of ps.slice(1)) await joinLocalGroup(db, g.id, q.id)
  localStorage.setItem(SESSION_KEY, ps[0]!.id)
}

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )

const call = async (text: string) =>
  expect(await screen.findByLabelText(`Score call ${text}`)).toBeInTheDocument()

beforeEach(seed)

describe('empty states', () => {
  it('Home invites a first match', { timeout: 30_000 }, async () => {
    at('/home')
    expect(await screen.findByText(/your first game is waiting/i, {}, { timeout: 20_000 })).toBeInTheDocument()
  })
  it('Matches shows a start prompt', async () => {
    at('/matches')
    expect(await screen.findByText(/no matches yet/i)).toBeInTheDocument()
  })
})

describe('full doubles scoring flow', { timeout: 60_000 }, () => {
  it('start → score with side-out and undo → finish → history', async () => {
    const user = userEvent.setup()
    at('/matches/new/pick')

    for (const name of [/kean/i, /alex/i, /mark/i, /jay/i]) {
      await user.click(await screen.findByRole('button', { name }))
    }
    await user.click(screen.getByRole('button', { name: /start match/i }))

    await call('0-0-2')
    const teamA = () => screen.getByRole('button', { name: /rally won by kean/i })
    const teamB = () => screen.getByRole('button', { name: /rally won by mark/i })

    for (let i = 0; i < 3; i++) await user.click(teamA())
    await call('3-0-2')
    await user.click(teamB()) // first fault at server 2 → side-out
    await call('0-3-1')
    await user.click(screen.getByRole('button', { name: /undo/i }))
    await call('3-0-2')

    for (let i = 0; i < 8; i++) await user.click(teamA())
    await call('11-0-2')
    expect(within(await screen.findByRole('region', { name: 'Game over' })).getByText('Kean & Alex win 11–0')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save result' }))

    // Match detail, then history
    expect(await screen.findByText(/winner/i)).toBeInTheDocument()
    const matches = await db.matches.toArray()
    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({ status: 'completed', score_a: 11, score_b: 0, winner: 'A' })
  })

  it('history lists the finished match with the result', async () => {
    const user = userEvent.setup()
    at('/matches/new/pick')
    for (const name of [/kean/i, /alex/i, /mark/i, /jay/i]) await user.click(await screen.findByRole('button', { name }))
    await user.click(screen.getByRole('button', { name: /start match/i }))
    await call('0-0-2')
    for (let i = 0; i < 11; i++) await user.click(screen.getByRole('button', { name: /rally won by kean/i }))
    await call('11-0-2')
    await user.click(screen.getByRole('button', { name: 'Save result' }))
    await screen.findByText(/winner/i)

    // M9: history lives under Me → Your games.
    await user.click(within(screen.getByRole('navigation', { name: /primary/i })).getByRole('link', { name: /^me$/i }))
    await user.click(await screen.findByRole('link', { name: /your games/i }))
    const history = await screen.findByRole('heading', { name: /history/i })
    const list = history.nextElementSibling as HTMLElement
    expect(within(list).getByText('11–0')).toBeInTheDocument()
    expect(within(list).getByText('W')).toBeInTheDocument()
  })
})

describe('keyboard', { timeout: 60_000 }, () => {
  it('moves focus to Save result when the game is decided', async () => {
    const user = userEvent.setup()
    at('/matches/new/pick')
    await user.click(await screen.findByRole('radio', { name: /singles/i }))
    for (const name of [/kean/i, /alex/i]) await user.click(await screen.findByRole('button', { name }))
    await user.click(screen.getByRole('button', { name: /start match/i }))

    const teamA = async () => screen.findByRole('button', { name: /rally won by kean/i })
    for (let i = 0; i < 11; i++) {
      const before = screen.queryByLabelText(/^Score call /)?.getAttribute('aria-label')
      await user.click(await teamA())
      await screen.findByLabelText((l) => l.startsWith('Score call ') && l !== before)
    }
    expect(within(await screen.findByRole('region', { name: 'Game over' })).getByText('Kean wins 11–0')).toBeInTheDocument()
    // The rally button is now disabled; focus must not be left on it (browsers drop it to <body>).
    expect(screen.getByRole('button', { name: 'Save result' })).toHaveFocus()
  })
})

async function startDoubles(user: ReturnType<typeof userEvent.setup>) {
  at('/play/pick')
  for (const name of [/kean/i, /alex/i, /mark/i, /jay/i]) await user.click(await screen.findByRole('button', { name }))
  await user.click(screen.getByRole('button', { name: /start match/i }))
  await call('0-0-2')
}
async function winElevenNil(user: ReturnType<typeof userEvent.setup>) {
  for (let i = 0; i < 11; i++) {
    const before = screen.queryByLabelText(/^Score call /)?.getAttribute('aria-label')
    await user.click(screen.getByRole('button', { name: /rally won by kean/i }))
    await screen.findByLabelText((l) => l.startsWith('Score call ') && l !== before)
  }
  await call('11-0-2')
}

describe('game over (M9 Part 2)', { timeout: 60_000 }, () => {
  it('no Finish button while the game is on', async () => {
    const user = userEvent.setup()
    await startDoubles(user)
    expect(screen.queryByRole('button', { name: /finish|save result/i })).toBeNull()
  })

  it('the game-over card shows each PickleRank change before saving', async () => {
    const user = userEvent.setup()
    await startDoubles(user)
    await winElevenNil(user)
    const card = await screen.findByRole('region', { name: 'Game over' })
    expect(within(card).getByText('Kean & Alex win 11–0')).toBeInTheDocument()
    expect(await within(card).findAllByText('1000 → 1016')).toHaveLength(2)
    expect(within(card).getAllByText('1000 → 984')).toHaveLength(2)
    expect((await db.matches.toArray())[0]!.status).not.toBe('completed')
  })

  it('Undo last point on the card takes the game back', async () => {
    const user = userEvent.setup()
    await startDoubles(user)
    await winElevenNil(user)
    const card = await screen.findByRole('region', { name: 'Game over' })
    await user.click(within(card).getByRole('button', { name: 'Undo last point' }))
    await call('10-0-2')
    expect(screen.queryByRole('region', { name: 'Game over' })).toBeNull()
    expect(screen.getByRole('button', { name: /rally won by kean/i })).toBeEnabled()
  })

  it('a double tap on Save result finishes the match once', async () => {
    const user = userEvent.setup()
    await startDoubles(user)
    await winElevenNil(user)
    await user.dblClick(screen.getByRole('button', { name: 'Save result' }))
    await screen.findByText(/winner/i)
    const finished = (await db.match_events.toArray()).filter((e) => e.type === 'MATCH_FINISHED')
    expect(finished).toHaveLength(1)
  })

  it('a scorer who did not play sees every change and no "you pass" line', async () => {
    const user = userEvent.setup()
    const [kean, alex, , jay] = await Promise.all(['Kean', 'Alex', 'Mark', 'Jay'].map(async (n) => (await db.players.where('display_name').equals(n).first())!))
    const group = (await db.groups.toArray())[0]!
    localStorage.setItem(SESSION_KEY, jay!.id)
    const m = await startMatch(db, { group_id: group.id, scorer_id: jay!.id, format: 'singles', target_points: 11, win_by: 2, teams: { A: [kean!.id], B: [alex!.id] } })
    at(`/matches/${m.id}/score`)
    await call('0-0')
    for (let i = 0; i < 11; i++) {
      const before = screen.queryByLabelText(/^Score call /)?.getAttribute('aria-label')
      await user.click(screen.getByRole('button', { name: /rally won by kean/i }))
      await screen.findByLabelText((l) => l.startsWith('Score call ') && l !== before)
    }
    const card = await screen.findByRole('region', { name: 'Game over' })
    expect(await within(card).findAllByText(/→/)).toHaveLength(2)
    expect(within(card).queryByText(/you pass/i)).toBeNull()
  })
})
