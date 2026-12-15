import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { demoStore } from '../../src/app/rouletteStore'
import { createLocalGroup, createLocalPlayer, joinLocalGroup } from '../../src/db/repo'
import { db } from '../../src/db/schema'
import type { AlertPrefs, AlertSupport } from '../../src/lib/push'

// The browser side (permission, push subscription, server) is stubbed: these
// tests cover what each screen shows and which action a tap runs.
const fake = vi.hoisted(() => ({
  support: 'ok' as AlertSupport,
  on: false,
  prefs: { court: true, next: true, session: true, organizer: true, reminder: true, games: true, kudos: true } as AlertPrefs,
  turnOn: vi.fn(async () => null as string | null),
  turnOff: vi.fn(async () => {}),
  setPrefs: vi.fn(async (_p: AlertPrefs) => null as string | null),
  test: vi.fn(async () => null as string | null),
}))
vi.mock('../../src/lib/push', async (orig) => ({
  ...(await orig<typeof import('../../src/lib/push')>()),
  useAlerts: () => fake,
  turnOffAlerts: fake.turnOff,
}))

const SESSION_KEY = 'pickle.session.player_id'
const id: Record<string, string> = {}
let groupId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  Object.assign(fake, { support: 'ok', on: false })
  for (const f of [fake.turnOn, fake.turnOff, fake.setPrefs, fake.test]) f.mockClear()
  for (const n of ['Kean', 'Alex']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })).id
  await joinLocalGroup(db, groupId, id.Alex!)
  localStorage.setItem(SESSION_KEY, id.Kean!)
})

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

describe('Turn alerts on the profile', () => {
  it('off by default; the switch turns them on', async () => {
    const user = userEvent.setup()
    at('/profile')
    // First render loads the lazy pages cold; slow machines need longer than the 5 s default.
    const sw = await screen.findByRole('switch', { name: 'Alerts on this device' }, { timeout: 12_000 })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    await user.click(sw)
    expect(fake.turnOn).toHaveBeenCalled()
    expect(await screen.findByText(/Alerts are on\./)).toHaveAttribute('role', 'status')
  })

  it('when on: one checkbox per alert type, and a test alert', async () => {
    const user = userEvent.setup()
    fake.on = true
    at('/profile')
    const section = (await screen.findByRole('heading', { name: 'Turn alerts' })).closest('section')!
    const boxes = within(section).getAllByRole('checkbox')
    expect(boxes).toHaveLength(7)
    expect(boxes.every((b) => (b as HTMLInputElement).checked)).toBe(true)
    await user.click(within(section).getByRole('checkbox', { name: /Session started/ }))
    expect(fake.setPrefs).toHaveBeenCalledWith({ court: true, next: true, session: false, organizer: true, reminder: true, games: true, kudos: true })
    await user.click(within(section).getByRole('button', { name: 'Send me a test alert' }))
    expect(fake.test).toHaveBeenCalled()
  })

  it('the Games checkbox turns game alerts off', async () => {
    const user = userEvent.setup()
    fake.on = true
    fake.setPrefs.mockClear()
    at('/profile')
    const section = (await screen.findByRole('heading', { name: 'Turn alerts' })).closest('section')!
    const games = within(section).getByRole('checkbox', { name: /Games/ })
    expect(within(section).getByText('New games and cancellations in your groups.')).toBeInTheDocument()
    await user.click(games)
    expect(fake.setPrefs).toHaveBeenCalledWith({ court: true, next: true, session: true, organizer: true, reminder: true, games: false, kudos: true })
  })

  it('the Kudos checkbox turns kudos alerts off', async () => {
    const user = userEvent.setup()
    fake.on = true
    fake.setPrefs.mockClear()
    at('/profile')
    const section = (await screen.findByRole('heading', { name: 'Turn alerts' })).closest('section')!
    const kudos = within(section).getByRole('checkbox', { name: /Kudos/ })
    expect(within(section).getByText('Someone gives you kudos after a game.')).toBeInTheDocument()
    await user.click(kudos)
    expect(fake.setPrefs).toHaveBeenCalledWith({ court: true, next: true, session: true, organizer: true, reminder: true, games: true, kudos: false })
  })

  it('alert choices saved before Games or Kudos existed read both as on', async () => {
    localStorage.setItem('pickle.alerts', JSON.stringify({ on: true, prefs: { court: false, next: true, session: true, organizer: true, reminder: true } }))
    const { readStoredAlerts } = await vi.importActual<typeof import('../../src/lib/push')>('../../src/lib/push')
    expect(readStoredAlerts().prefs).toEqual({ court: false, next: true, session: true, organizer: true, reminder: true, games: true, kudos: true })
  })

  it('iPhone in Safari: Add to Home Screen steps instead of the switch', async () => {
    fake.support = 'install'
    at('/profile')
    expect(await screen.findByText(/add PICKLE to your Home Screen first/)).toBeInTheDocument()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('Switch player turns this device off', async () => {
    const user = userEvent.setup()
    at('/profile')
    await user.click(await screen.findByRole('button', { name: /Switch player/ }))
    expect(fake.turnOff).toHaveBeenCalled()
  })
})

describe('Alerts guide', () => {
  it('opens without signing in and covers the alerts, iPhone, Android and troubleshooting', async () => {
    localStorage.clear()
    at('/alerts')
    expect(await screen.findByRole('heading', { level: 1, name: 'Turn alerts' })).toBeInTheDocument()
    for (const t of ['Head to Court 2', 'You’re up next', 'Session started', 'You’re the organizer now']) expect(screen.getByText(t)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'On iPhone or iPad' })).toHaveTextContent('Add to Home Screen')
    expect(screen.getByRole('region', { name: 'On Android' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Not getting alerts?' })).toBeInTheDocument()
  })

  it('points to the Me tab, not Profile', async () => {
    at('/alerts')
    expect((await screen.findAllByText(/Me → Turn alerts/, {}, { timeout: 30_000 })).length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByText(/Profile →/)).not.toBeInTheDocument()
  })

  it('is linked from the profile', async () => {
    at('/profile')
    expect(await screen.findByRole('link', { name: 'How alerts work' })).toHaveAttribute('href', '/alerts')
  })
})

describe('Home session card', () => {
  it('offers alerts until they are on', async () => {
    const user = userEvent.setup()
    await demoStore.open(groupId, { target: 11, session: { format: 'doubles', mode: 'random', courts: [{ teams: null, matchId: null }], queue: [id.Kean!], leaving: [], started: false } })
    at('/home')
    const card = await screen.findByRole('region', { name: 'Live session: Crew' })
    await user.click(within(card).getByRole('button', { name: /Get alerts when it's your turn/ }))
    expect(fake.turnOn).toHaveBeenCalled()
  })
})

describe('In-app banner', () => {
  it('shows an alert that arrives while the app is open, and opens the board', async () => {
    const user = userEvent.setup()
    const sw = new EventTarget()
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: sw })
    try {
      at('/home')
      await screen.findByText(/good (morning|afternoon|evening)/i)
      act(() => {
        sw.dispatchEvent(new MessageEvent('message', { data: { type: 'pickle-alert', title: 'Head to Court 1', body: 'Court 1: you and Alex vs Sam and Lea', url: `/matches/new?group=${groupId}` } }))
      })
      const banner = (await screen.findByText('Court 1: you and Alex vs Sam and Lea')).closest('[role=status]') as HTMLElement
      await user.click(within(banner).getByRole('button', { name: /Head to Court 1/ }))
      expect(await screen.findByRole('heading', { name: /roulette/i })).toBeInTheDocument()
    } finally {
      delete (navigator as unknown as Record<string, unknown>).serviceWorker
    }
  })

  it('on the board for another group, tapping it switches to the group in the alert', async () => {
    const user = userEvent.setup()
    const other = (await createLocalGroup(db, { name: 'Weekday', created_by: id.Kean! })).id
    localStorage.setItem('pickle.last-group', groupId)
    const sw = new EventTarget()
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: sw })
    try {
      at('/matches/new')
      const select = await screen.findByLabelText('Which group?')
      expect(select).toHaveDisplayValue('Crew')
      act(() => {
        sw.dispatchEvent(new MessageEvent('message', { data: { type: 'pickle-alert', title: 'Session started', body: 'Kean opened a board for Weekday.', url: `/matches/new?group=${other}` } }))
      })
      await user.click(await screen.findByRole('button', { name: /Session started/ }))
      await waitFor(() => expect(screen.getByLabelText('Which group?')).toHaveDisplayValue('Weekday'))
    } finally {
      delete (navigator as unknown as Record<string, unknown>).serviceWorker
    }
  })
})
