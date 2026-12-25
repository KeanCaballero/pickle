import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch, verifyLocalPin } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
let kean = ''
let alex = ''
let groupId = ''
let matchId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  // Demo mode: the first profile made on the device is the admin.
  kean = (await createLocalPlayer(db, { display_name: 'Kean', avatar: '🥒', pin: '123456' })).id
  await new Promise((r) => setTimeout(r, 5)) // distinct created_at
  alex = (await createLocalPlayer(db, { display_name: 'Alex', avatar: '🔥', pin: '111111' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: kean })).id
  await joinLocalGroup(db, groupId, alex)
  const m = await startMatch(db, {
    group_id: groupId,
    scorer_id: kean,
    format: 'singles',
    target_points: 11,
    win_by: 2,
    teams: { A: [kean], B: [alex] },
  })
  await enterFinalScore(db, m.id, kean, { A: 11, B: 6 })
  matchId = m.id
})

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )

describe('admin', () => {
  it('is hidden from non-admins: no link on Profile, and /admin sends them Home', async () => {
    localStorage.setItem(SESSION_KEY, alex)
    at('/profile')
    expect(await screen.findByRole('button', { name: /switch player/i }, { timeout: 15_000 })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /admin/i })).toBeNull()
    document.body.innerHTML = ''
    at('/admin')
    expect(await screen.findByText(/good (morning|afternoon|evening)/i, {}, { timeout: 15_000 })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /^admin$/i })).toBeNull()
  })

  it('an admin sees the link and can rename a player', async () => {
    localStorage.setItem(SESSION_KEY, kean)
    const user = userEvent.setup()
    at('/profile')
    await user.click(await screen.findByRole('link', { name: /admin/i }))
    await user.type(await screen.findByLabelText('Search players'), 'Ale')
    await user.click(await screen.findByRole('button', { name: /edit alex/i }))
    const name = screen.getByLabelText('Display name')
    await user.clear(name)
    await user.type(name, 'Mariel')
    await user.click(screen.getByRole('button', { name: '🌊' }))
    await user.click(screen.getByRole('button', { name: /^save$/i }))
    expect(await screen.findByText(/saved mariel/i)).toBeInTheDocument()
    expect(await db.players.get(alex)).toMatchObject({ id: alex, display_name: 'Mariel', avatar: '🌊' })
  })

  it('an admin can reset a PIN; the player keeps their id', async () => {
    localStorage.setItem(SESSION_KEY, kean)
    const user = userEvent.setup()
    at('/admin')
    await user.type(await screen.findByLabelText('Search players'), 'Alex')
    await user.click(await screen.findByRole('button', { name: /reset pin/i }))
    await user.type(screen.getByLabelText('New PIN'), '222222')
    await user.type(screen.getByLabelText('Confirm new PIN'), '222333')
    await user.click(screen.getByRole('button', { name: /set new pin/i }))
    expect(await screen.findByText(/don't match/i)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Confirm new PIN'))
    await user.type(screen.getByLabelText('Confirm new PIN'), '222222')
    await user.click(screen.getByRole('button', { name: /set new pin/i }))
    expect(await screen.findByText(/new pin set for alex/i)).toBeInTheDocument()
    expect(await verifyLocalPin(db, alex, '222222')).toBe(true)
    expect(await verifyLocalPin(db, alex, '111111')).toBe(false)
  })

  it('unlocks locked PINs and manages admin roles with last-admin protection', async () => {
    localStorage.setItem(SESSION_KEY, kean)
    localStorage.setItem(
      'pickle.demo.pinlocks.v1',
      JSON.stringify({
        [alex]: { failures: 5, locked_until: new Date(Date.now() + 600_000).toISOString(), is_locked: true },
      }),
    )
    const user = userEvent.setup()
    at('/admin')

    await user.type(await screen.findByLabelText('Search players'), 'Alex')
    expect(await screen.findByText('PIN locked')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Unlock PIN' }))
    expect(await screen.findByText(/unlocked pin attempts for alex/i)).toBeInTheDocument()

    // Grant admin to Alex, verify Overview lists 2 admins, then remove Alex cleanly, and guard last admin
    await user.click(screen.getByRole('button', { name: 'Make admin' }))
    expect(await screen.findByText(/alex is now an admin/i)).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Overview' }))
    expect(await screen.findByText('Admins (2)')).toBeInTheDocument()
    const removeButtons = screen.getAllByRole('button', { name: 'Remove admin' })
    await user.click(removeButtons[1]!)
    expect(await screen.findByText(/removed admin access/i)).toBeInTheDocument()
    expect(await screen.findByText('Admins (1)')).toBeInTheDocument()

    // Trying to remove the last remaining admin shows error alert
    await user.click(screen.getByRole('button', { name: 'Remove admin' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/at least one admin must remain/i)
  })

  it('moderates groups, inspects and voids matches, recomputes ratings, and records audit logs', async () => {
    localStorage.setItem(SESSION_KEY, kean)
    const user = userEvent.setup()
    at('/admin')

    // Groups tab
    await user.click(await screen.findByRole('tab', { name: 'Groups' }))
    await user.click(await screen.findByRole('button', { name: 'Manage' }))
    const groupDialog = await screen.findByRole('dialog', { name: 'Manage Crew' })
    await user.click(within(groupDialog).getByRole('button', { name: 'Reset code' }))
    expect(await screen.findByText(/new code for crew:/i)).toBeInTheDocument()
    await user.click(within(groupDialog).getByRole('button', { name: 'Close' }))

    // Matches tab: inspect events and void match
    await user.click(screen.getByRole('tab', { name: 'Matches' }))
    await user.click(await screen.findByRole('button', { name: 'Events' }))
    const evDialog = await screen.findByRole('dialog', { name: 'Match sync events' })
    expect(within(evDialog).getByText(/events for match/i)).toBeInTheDocument()
    await user.click(within(evDialog).getByRole('button', { name: 'Close' }))

    await user.click(screen.getByRole('button', { name: 'Void match' }))
    const voidDialog = await screen.findByRole('dialog', { name: 'Void this match?' })
    await user.type(within(voidDialog).getByLabelText('Reason (optional)'), 'Test void')
    await user.click(within(voidDialog).getByRole('button', { name: 'Void match' }))
    expect(await screen.findByText(/match voided/i)).toBeInTheDocument()
    expect(await db.matches.get(matchId)).toBeUndefined()

    // Overview recompute
    await user.click(screen.getByRole('tab', { name: 'Overview' }))
    await user.click(await screen.findByRole('button', { name: 'Recompute PickleRank' }))
    const recomputeDialog = await screen.findByRole('dialog', { name: 'Recompute PickleRank?' })
    await user.click(within(recomputeDialog).getByRole('button', { name: 'Recompute' }))
    expect(await screen.findByText(/picklerank recomputed/i)).toBeInTheDocument()

    // Audit tab
    await user.click(screen.getByRole('tab', { name: 'Audit' }))
    expect(await screen.findByText(/void_match/i)).toBeInTheDocument()
    expect(await screen.findByText(/recompute_ratings/i)).toBeInTheDocument()
  })
})
