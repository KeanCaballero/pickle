import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Live mode, with the network-facing auth calls replaced.
vi.mock('../../src/lib/env', () => ({
  env: { supabaseUrl: 'https://example.supabase.co', supabaseKey: 'sb_publishable_test' },
  isDemoMode: false,
}))
const fn = {
  findPlayers: vi.fn(),
  signIn: vi.fn(),
  createGroup: vi.fn(),
  joinGroup: vi.fn(),
  groupCode: vi.fn(),
  manageGroup: vi.fn(),
}
vi.mock('../../src/app/auth', () => ({
  auth: {
    findPlayers: (...a: unknown[]) => fn.findPlayers(...a),
    signIn: (...a: unknown[]) => fn.signIn(...a),
    createGroup: (...a: unknown[]) => fn.createGroup(...a),
    joinGroup: (...a: unknown[]) => fn.joinGroup(...a),
    groupCode: (...a: unknown[]) => fn.groupCode(...a),
    manageGroup: (...a: unknown[]) => fn.manageGroup(...a),
    signOut: async () => {},
  },
}))

const { AppRoutes } = await import('../../src/app/App')
const { db } = await import('../../src/db/schema')

const ME = 'p-kean'
const WAIT = { timeout: 10000 }
const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

async function seed(inGroup: boolean) {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  sessionStorage.clear()
  await db.players.put({ id: ME, display_name: 'Kean', avatar: '🌊', created_at: '2026-12-05T00:00:00Z' })
  if (inGroup) {
    await db.groups.put({ id: 'g1', name: 'Tuesday Crew', created_by: ME, created_at: '2026-12-05T00:00:00Z' })
    await db.group_members.put({ group_id: 'g1', player_id: ME, role: 'host', joined_at: '2026-12-05T00:00:00Z' })
  }
  localStorage.setItem('pickle.session.player_id', ME)
}

beforeEach(() => Object.values(fn).forEach((f) => f.mockReset()))

describe('no group yet', () => {
  beforeEach(() => seed(false))

  it('offers Join or Start in a sheet that ✕ closes for this visit', async () => {
    const user = userEvent.setup()
    const { unmount } = at('/home')
    const sheet = await screen.findByRole('dialog', { name: /join or start a group/i }, WAIT)
    expect(within(sheet).getByRole('button', { name: /join with a code/i })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: /start a group/i })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Close' }))
    expect(sheet).not.toHaveAttribute('open')
    // the dashboard still works and keeps a way in
    expect(screen.getByRole('heading', { name: /good (morning|afternoon|evening)/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /find your group/i })).toBeInTheDocument()
    unmount()
    at('/home')
    await screen.findByRole('heading', { name: /find your group/i }, WAIT)
    expect(screen.getByRole('dialog', { hidden: true })).not.toHaveAttribute('open')
  })

  it('starts a group and shows its code to share', async () => {
    const user = userEvent.setup()
    fn.createGroup.mockResolvedValue({ ok: true, value: { groupId: 'g9', code: 'ABC234' } })
    at('/home')
    const sheet = await screen.findByRole('dialog', { name: /join or start a group/i }, WAIT)
    await user.click(within(sheet).getByRole('button', { name: /start a group/i }))
    await user.type(within(sheet).getByLabelText(/group name/i), 'Tuesday Crew')
    await user.click(within(sheet).getByRole('button', { name: /^start group$/i }))
    expect(fn.createGroup).toHaveBeenCalledWith('Tuesday Crew')
    expect(await within(sheet).findByLabelText('Group code ABC234')).toBeInTheDocument()
  })

  it('shows the server’s refusal when a code is wrong', async () => {
    const user = userEvent.setup()
    fn.joinGroup.mockResolvedValue({ ok: false, error: "That code didn't work. Check it with your group." })
    at('/home')
    const sheet = await screen.findByRole('dialog', { name: /join or start a group/i }, WAIT)
    await user.click(within(sheet).getByRole('button', { name: /join with a code/i }))
    await user.type(within(sheet).getByLabelText(/group code/i), 'nope99')
    await user.click(within(sheet).getByRole('button', { name: /^join group$/i }))
    expect(fn.joinGroup).toHaveBeenCalledWith('nope99')
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(/didn't work/i)
  })
})

describe('in a group', () => {
  beforeEach(() => seed(true))

  it('sees no Join / Start sheet', async () => {
    at('/home')
    await screen.findByRole('heading', { name: /good (morning|afternoon|evening)/i }, WAIT)
    expect(screen.queryByRole('heading', { name: /find your group/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('signing in on a new device', () => {
  beforeEach(() => seed(false))

  it('finds players by name and tells two Alexes apart by their groups', async () => {
    const user = userEvent.setup()
    localStorage.clear()
    fn.findPlayers.mockResolvedValue({
      ok: true,
      value: [
        { id: 'a1', display_name: 'Alex', avatar: '🦊', groups: ['Tuesday Crew'] },
        { id: 'a2', display_name: 'Alex', avatar: '🐻', groups: ['Court 5', 'Weekend'] },
      ],
    })
    at('/profiles')
    await user.type(await screen.findByLabelText(/your name/i, {}, WAIT), 'Al')
    const results = await screen.findAllByRole('link', { name: /alex/i }, WAIT)
    expect(fn.findPlayers).toHaveBeenLastCalledWith('Al')
    expect(results).toHaveLength(2)
    expect(results[0]).toHaveTextContent('Tuesday Crew')
    expect(results[1]).toHaveTextContent('Court 5 · Weekend')
  })

  it('shows how long a locked profile must wait', async () => {
    const user = userEvent.setup()
    localStorage.clear()
    fn.signIn.mockResolvedValue({ ok: false, error: 'Too many wrong PINs. Try again in 12 minutes.' })
    at(`/login/${ME}`)
    await screen.findByRole('heading', { name: /kean/i }, WAIT)
    for (const d of '123456') await user.click(screen.getByRole('button', { name: d }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 12 minutes')
  })
})

describe('new match', () => {
  async function twoGroups() {
    await seed(true)
    const add = async (id: string, name: string, group: string) => {
      await db.players.put({ id, display_name: name, avatar: '🎾', created_at: '2026-12-05T00:00:00Z' })
      await db.group_members.put({ group_id: group, player_id: id, role: 'member', joined_at: '2026-12-05T00:00:00Z' })
    }
    await db.groups.put({ id: 'g2', name: 'Weekend Smash', created_by: ME, created_at: '2026-12-05T00:00:00Z' })
    await db.group_members.put({ group_id: 'g2', player_id: ME, role: 'member', joined_at: '2026-12-05T00:00:00Z' })
    await add('p-alex', 'Alex', 'g1')
    await add('p-sam', 'Sam', 'g2')
  }
  const listed = () => screen.queryAllByRole('button', { pressed: false }).map((b) => b.textContent)

  it('with no group, offers Join with a code and Start a group', async () => {
    await seed(false)
    sessionStorage.setItem('pickle.group-choice.dismissed', '1')
    at('/matches/new/pick')
    expect(await screen.findByRole('button', { name: /join with a code/i }, WAIT)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /start a group/i })).toBeInTheDocument()
  })

  it('lists only the chosen group’s players, and switching group changes the list', async () => {
    await twoGroups()
    const user = userEvent.setup()
    at('/matches/new/pick')
    const select = await screen.findByRole('combobox', { name: /which group/i }, WAIT)
    await screen.findByRole('button', { name: /alex/i }, WAIT)
    expect(screen.queryByRole('button', { name: /sam/i })).toBeNull()
    await user.selectOptions(select, 'Weekend Smash')
    expect(await screen.findByRole('button', { name: /sam/i }, WAIT)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /alex/i })).toBeNull()
    expect(listed().some((t) => t?.includes('Kean'))).toBe(true)
  })

  it('remembers the last group used', async () => {
    await twoGroups()
    localStorage.setItem('pickle.last-group', 'g2')
    at('/matches/new/pick')
    const select = await screen.findByRole('combobox', { name: /which group/i }, WAIT)
    expect((select as HTMLSelectElement).value).toBe('g2')
    expect(await screen.findByRole('button', { name: /sam/i }, WAIT)).toBeInTheDocument()
  })
})
