import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Live mode, with the network-facing auth calls replaced.
vi.mock('../../src/lib/env', () => ({
  env: { supabaseUrl: 'https://example.supabase.co', supabaseKey: 'sb_publishable_test' },
  isDemoMode: false,
}))
const joinGroup = vi.fn()
const inviteCode = vi.fn()
vi.mock('../../src/app/auth', () => ({
  auth: {
    joinGroup: (...a: unknown[]) => joinGroup(...a),
    inviteCode: () => inviteCode(),
    signOut: async () => {},
  },
}))

const { AppRoutes } = await import('../../src/app/App')
const { db } = await import('../../src/db/schema')

const ME = 'p-kean'
const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

async function seed(joined: boolean) {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  sessionStorage.clear()
  await db.players.put({ id: ME, display_name: 'Kean', avatar: '🌊', created_at: '2026-12-05T00:00:00Z' })
  if (joined) await db.group_members.put({ group_id: 'g1', player_id: ME, role: 'member', joined_at: '2026-12-05T00:00:00Z' })
  localStorage.setItem('pickle.session.player_id', ME)
}

beforeEach(() => {
  joinGroup.mockReset()
  inviteCode.mockReset()
})

describe('before joining the group', () => {
  beforeEach(() => seed(false))

  it('lands on the dashboard with a join pop-up that can be closed with ✕', async () => {
    const user = userEvent.setup()
    at('/home')
    const dialog = await screen.findByRole('dialog', { name: /join your group/i }, { timeout: 5000 })
    expect(dialog).toHaveAttribute('open')
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(dialog).not.toHaveAttribute('open')
    // still on the dashboard, with a way to join later
    expect(screen.getByRole('heading', { name: /good (morning|afternoon|evening)/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /join your group/i, level: 2 })).toBeInTheDocument()
  })

  it('does not pop up again in the same visit after it was dismissed', async () => {
    sessionStorage.setItem('pickle.join-prompt.dismissed', '1')
    at('/home')
    await screen.findByRole('heading', { name: /good (morning|afternoon|evening)/i })
    expect(await screen.findByRole('dialog', { hidden: true })).not.toHaveAttribute('open')
  })

  it('joins with a code and the prompt goes away', async () => {
    const user = userEvent.setup()
    joinGroup.mockImplementation(async (id: string) => {
      await db.group_members.put({ group_id: 'g1', player_id: id, role: 'member', joined_at: '2026-12-05T01:00:00Z' })
      return { ok: true, value: undefined }
    })
    at('/home')
    const dialog = await screen.findByRole('dialog', { name: /join your group/i })
    await user.type(within(dialog).getByLabelText(/group code/i), 'secret-code')
    await user.click(within(dialog).getByRole('button', { name: /join group/i }))
    expect(joinGroup).toHaveBeenCalledWith(ME, 'secret-code')
    await vi.waitFor(() => expect(screen.queryByRole('heading', { name: /join your group/i, level: 2 })).not.toBeInTheDocument())
  })

  it('shows the server’s refusal inline', async () => {
    const user = userEvent.setup()
    joinGroup.mockResolvedValue({ ok: false, error: "That code didn't work. Check it with your group." })
    at('/home')
    const dialog = await screen.findByRole('dialog', { name: /join your group/i })
    await user.type(within(dialog).getByLabelText(/group code/i), 'nope')
    await user.click(within(dialog).getByRole('button', { name: /join group/i }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/didn't work/i)
  })

  it('asks to join before starting a match', async () => {
    sessionStorage.setItem('pickle.join-prompt.dismissed', '1')
    at('/matches/new')
    expect(await screen.findByText(/join your group first/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /start match/i })).not.toBeInTheDocument()
  })

  it('does not offer the group code to non-members', async () => {
    sessionStorage.setItem('pickle.join-prompt.dismissed', '1')
    at('/players')
    await screen.findByRole('heading', { name: 'Players' })
    expect(screen.queryByRole('button', { name: /show group code/i })).not.toBeInTheDocument()
  })
})

describe('members', () => {
  beforeEach(() => seed(true))

  it('see no join prompt', async () => {
    at('/home')
    await screen.findByRole('heading', { name: /good (morning|afternoon|evening)/i })
    expect(screen.queryByRole('heading', { name: /join your group/i })).not.toBeInTheDocument()
  })

  it('can reveal the group code to share it', async () => {
    const user = userEvent.setup()
    inviteCode.mockResolvedValue({ ok: true, value: 'PICKLE-42' })
    at('/players')
    await user.click(await screen.findByRole('button', { name: /show group code/i }))
    expect(await screen.findByLabelText('Group code PICKLE-42')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /copy/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /share/i })).toBeInTheDocument()
  })
})
