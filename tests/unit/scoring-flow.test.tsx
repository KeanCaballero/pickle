import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, joinLocalGroup } from '../../src/db/repo'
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
  it('Home invites a first match', async () => {
    at('/home')
    expect(await screen.findByText(/your first game is waiting/i)).toBeInTheDocument()
  })
  it('Matches shows a start prompt', async () => {
    at('/matches')
    expect(await screen.findByText(/no matches yet/i)).toBeInTheDocument()
  })
})

describe('full doubles scoring flow', () => {
  it('start → score with side-out and undo → finish → history', async () => {
    const user = userEvent.setup()
    at('/matches/new/pick')

    for (const name of [/kean/i, /alex/i, /mark/i, /jay/i]) {
      await user.click(await screen.findByRole('button', { name }))
    }
    await user.click(screen.getByRole('button', { name: /start match/i }))

    await call('0-0-2')
    const teamA = () => screen.getByRole('button', { name: /rally won by team a/i })
    const teamB = () => screen.getByRole('button', { name: /rally won by team b/i })

    for (let i = 0; i < 3; i++) await user.click(teamA())
    await call('3-0-2')
    await user.click(teamB()) // first fault at server 2 → side-out
    await call('0-3-1')
    await user.click(screen.getByRole('button', { name: /undo/i }))
    await call('3-0-2')

    for (let i = 0; i < 8; i++) await user.click(teamA())
    await call('11-0-2')
    expect(await screen.findByText(/team a wins/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /finish match/i }))
    const sheet = await screen.findByRole('dialog', { name: /finish match/i })
    await user.click(within(sheet).getByRole('button', { name: /^finish$/i }))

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
    for (let i = 0; i < 11; i++) await user.click(screen.getByRole('button', { name: /rally won by team a/i }))
    await call('11-0-2')
    await user.click(screen.getByRole('button', { name: /finish match/i }))
    const sheet = await screen.findByRole('dialog', { name: /finish match/i })
    await user.click(within(sheet).getByRole('button', { name: /^finish$/i }))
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

describe('keyboard', () => {
  it('moves focus to Finish match when the game is decided', async () => {
    const user = userEvent.setup()
    at('/matches/new/pick')
    await user.click(await screen.findByRole('radio', { name: /singles/i }))
    for (const name of [/kean/i, /alex/i]) await user.click(await screen.findByRole('button', { name }))
    await user.click(screen.getByRole('button', { name: /start match/i }))

    const teamA = async () => screen.findByRole('button', { name: /rally won by team a/i })
    for (let i = 0; i < 11; i++) {
      const before = screen.queryByLabelText(/^Score call /)?.getAttribute('aria-label')
      await user.click(await teamA())
      await screen.findByLabelText((l) => l.startsWith('Score call ') && l !== before)
    }
    expect(await screen.findByText(/team a wins/i)).toBeInTheDocument()
    // The rally button is now disabled; focus must not be left on it (browsers drop it to <body>).
    expect(screen.getByRole('button', { name: /finish match/i })).toHaveFocus()
  })
})
