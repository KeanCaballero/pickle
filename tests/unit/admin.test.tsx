import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, joinLocalGroup, verifyLocalPin } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
let kean = ''
let alex = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  // Demo mode: the first profile made on the device is the admin.
  kean = (await createLocalPlayer(db, { display_name: 'Kean', avatar: '🥒', pin: '123456' })).id
  await new Promise((r) => setTimeout(r, 5)) // distinct created_at
  alex = (await createLocalPlayer(db, { display_name: 'Alex', avatar: '🔥', pin: '111111' })).id
  const g = await createLocalGroup(db, { name: 'Crew', created_by: kean })
  await joinLocalGroup(db, g.id, alex)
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
    expect(await screen.findByRole('button', { name: /switch player/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /admin/i })).toBeNull()
    document.body.innerHTML = ''
    at('/admin')
    expect(await screen.findByText(/good (morning|afternoon|evening)/i)).toBeInTheDocument()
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
})
