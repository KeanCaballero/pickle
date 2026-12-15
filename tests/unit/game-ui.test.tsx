import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { demoGames, type GameInput } from '../../src/app/gameStore'
import { SessionProvider } from '../../src/app/session'
import { GroupGames, NextGameCard } from '../../src/components/GameBits'
import { createLocalGroup, createLocalPlayer, joinLocalGroup } from '../../src/db/repo'
import { db } from '../../src/db/schema'
import { GameFormPage } from '../../src/pages/GameFormPage'
import { GamePage } from '../../src/pages/GamePage'

const id: Record<string, string> = {}
const NAMES = ['Kean', 'Mariel', 'Mark', 'Jay', 'Sam']
let groupId = ''
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString()
const setOnline = (v: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v })
const pad = (n: number) => String(n).padStart(2, '0')
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  setOnline(true)
  for (const n of NAMES) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Sunday Crew', created_by: id.Kean! })).id
  for (const n of NAMES.slice(1)) await joinLocalGroup(db, groupId, id[n]!)
  signIn('Kean')
})
afterEach(() => setOnline(true))

function signIn(name: string) {
  localStorage.setItem('pickle.session.player_id', id[name]!)
}

async function post(over: Partial<GameInput> = {}) {
  const r = await demoGames.post({ groupId, startsAt: inDays(2), tz: 'Asia/Manila', place: 'Rizal courts', note: '', cap: null, ...over })
  if (!r.ok) throw new Error(r.error)
  return r.id
}

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function renderAt(path: string) {
  return render(
    <SessionProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/games/:id" element={<GamePage store={demoGames} />} />
          <Route path="/games/:id/edit" element={<GameFormPage mode="edit" store={demoGames} />} />
          <Route path="/groups/:id/games/new" element={<GameFormPage mode="new" store={demoGames} />} />
          <Route path="/groups/:id" element={<GroupGames groupId={groupId} store={demoGames} />} />
          <Route path="/home" element={<NextGameCard store={demoGames} />} />
        </Routes>
        <Where />
      </MemoryRouter>
    </SessionProvider>,
  )
}

describe('group Games tab', () => {
  it('a host sees Post a game; a member does not', async () => {
    const { unmount } = renderAt(`/groups/${groupId}`)
    expect(await screen.findByRole('link', { name: 'Post a game' })).toBeInTheDocument()
    expect(screen.getByText('No games planned.')).toBeInTheDocument()
    unmount()
    signIn('Mariel')
    renderAt(`/groups/${groupId}`)
    expect(await screen.findByText('No games planned.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Post a game' })).toBeNull()
  })

  it('lists upcoming games', async () => {
    await post({ place: 'Rizal courts' })
    renderAt(`/groups/${groupId}`)
    expect(await screen.findByText(/Rizal courts/)).toBeInTheDocument()
  })
})

describe('post a game', () => {
  it('posting creates the game at that local time and opens it', async () => {
    const user = userEvent.setup()
    renderAt(`/groups/${groupId}/games/new`)
    const day = localDate(new Date(Date.now() + 3 * 86_400_000))
    const date = await screen.findByLabelText('Date')
    await user.clear(date)
    await user.type(date, day)
    expect(screen.getByLabelText('Time')).toHaveValue('19:00')
    await user.type(screen.getByLabelText('Place'), 'Rizal courts')
    await user.click(screen.getByRole('switch', { name: /Limit players/ }))
    expect(screen.getByLabelText('Players')).toHaveValue(8)
    await user.click(screen.getByRole('button', { name: 'Post game' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toMatch(/^\/games\//))
    const gid = screen.getByTestId('where').textContent!.split('/')[2]!
    const got = await demoGames.load(gid)
    if (!got || got === 'offline') throw new Error('missing')
    expect(got.game.startsAt).toBe(new Date(`${day}T19:00`).toISOString())
    expect(got.game).toMatchObject({ place: 'Rizal courts', cap: 8, groupId })
  })

  it('Post again next week pre-fills a date 7 days later', async () => {
    const start = new Date(Date.now() + 2 * 86_400_000)
    start.setHours(18, 30, 0, 0)
    const gid = await post({ startsAt: start.toISOString(), place: 'Rizal courts', cap: 12 })
    renderAt(`/groups/${groupId}/games/new?from=${gid}`)
    const next = new Date(start.getTime() + 7 * 86_400_000)
    expect(await screen.findByDisplayValue(localDate(next))).toBeInTheDocument()
    expect(screen.getByLabelText('Time')).toHaveValue('18:30')
    expect(screen.getByLabelText('Place')).toHaveValue('Rizal courts')
    expect(screen.getByLabelText('Players')).toHaveValue(12)
  })
})

describe('the game page', () => {
  it('tapping Going marks it and says you are in', async () => {
    const user = userEvent.setup()
    const gid = await post()
    renderAt(`/games/${gid}`)
    const going = await screen.findByRole('button', { name: 'Going' })
    expect(going).toHaveAttribute('aria-pressed', 'false')
    await user.click(going)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Going' })).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByText("You're in")).toBeInTheDocument()
    expect(await within(screen.getByRole('list', { name: /Going/ })).findByText('Kean')).toBeInTheDocument()
  })

  it('the tapped answer stays pressed until the stored answer catches up', async () => {
    const user = userEvent.setup()
    const gid = await post()
    // A store whose change feed is slow: the answer is saved, but the page isn't told yet.
    const quiet = { ...demoGames, watch: () => () => {} }
    render(
      <SessionProvider>
        <MemoryRouter initialEntries={[`/games/${gid}`]}>
          <Routes><Route path="/games/:id" element={<GamePage store={quiet} />} /></Routes>
        </MemoryRouter>
      </SessionProvider>,
    )
    await user.click(await screen.findByRole('button', { name: 'Maybe' }))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.getByRole('button', { name: 'Maybe' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('a full game puts you on the waitlist', async () => {
    const user = userEvent.setup()
    const gid = await post({ cap: 4 })
    for (const n of ['Mariel', 'Mark', 'Jay', 'Sam']) {
      signIn(n)
      await demoGames.answer(gid, 'going')
    }
    signIn('Kean')
    renderAt(`/games/${gid}`)
    await user.click(await screen.findByRole('button', { name: 'Going' }))
    expect(await screen.findByText('Waitlist #1')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Going (4/4)' })).toBeInTheDocument()
    // The names are visible headings too, not only for screen readers.
    expect(screen.getByRole('heading', { name: 'Going (4/4)' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Waitlist' })).toBeVisible()
  })

  it('an answer tapped offline says it will be sent', async () => {
    const user = userEvent.setup()
    const gid = await post()
    renderAt(`/games/${gid}`)
    const maybe = await screen.findByRole('button', { name: 'Maybe' })
    setOnline(false)
    await user.click(maybe)
    expect(await screen.findByText("Saved on this phone. Sends when you're online.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Maybe' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('an answer the server refused is shown', async () => {
    const gid = await post()
    localStorage.setItem('pickle.gameAnswers', JSON.stringify({ pending: {}, failed: { [gid]: 'This game is over or was cancelled.' } }))
    renderAt(`/games/${gid}`)
    expect(await screen.findByRole('alert')).toHaveTextContent('This game is over or was cancelled.')
  })

  it('the host cancels the game', async () => {
    const user = userEvent.setup()
    const gid = await post()
    renderAt(`/games/${gid}`)
    await user.click(await screen.findByRole('button', { name: 'Cancel game' }))
    const sheet = await screen.findByRole('dialog', { name: 'Cancel this game?' })
    expect(within(sheet).getByText('Everyone who said going or maybe gets an alert.')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Cancel game' }))
    expect(await screen.findByText('This game was cancelled.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Going' })).toBeNull()
  })

  it('a member sees no host buttons', async () => {
    const gid = await post()
    signIn('Mariel')
    renderAt(`/games/${gid}`)
    await screen.findByRole('button', { name: 'Going' })
    expect(screen.queryByRole('button', { name: 'Cancel game' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
  })
})

describe('Home next game card', () => {
  it('shows nothing without a game', async () => {
    const { container } = renderAt('/home')
    await new Promise((r) => setTimeout(r, 50))
    expect(container.querySelector('section')).toBeNull()
  })

  it('shows the next game with answer buttons', async () => {
    await post({ place: 'Rizal courts' })
    renderAt('/home')
    const card = await screen.findByRole('region', { name: 'Next game' })
    expect(within(card).getByText(/Rizal courts/)).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Going' })).toBeInTheDocument()
  })
})

describe('Start Roulette (M10 Part 2)', () => {
  it('an upcoming game links to Roulette with its group and game', async () => {
    const user = userEvent.setup()
    const gid = await post()
    renderAt(`/games/${gid}`)
    await user.click(await screen.findByRole('link', { name: 'Start Roulette' }))
    expect(screen.getByTestId('where')).toHaveTextContent(`/play?group=${groupId}&game=${gid}`)
  })

  it('a cancelled game has no Start Roulette', async () => {
    const gid = await post()
    await demoGames.cancel(gid)
    renderAt(`/games/${gid}`)
    await screen.findByText(/cancelled/i)
    expect(screen.queryByRole('link', { name: 'Start Roulette' })).toBeNull()
  })
})
