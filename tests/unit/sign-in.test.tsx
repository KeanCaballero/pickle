import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalPlayer } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
const WAIT = { timeout: 30_000 }

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
})

describe('Sign-in (M9 Part 4)', { timeout: 60_000 }, () => {
  it('a fresh device explains PICKLE and the PIN', async () => {
    at('/profiles')
    expect(await screen.findByRole('heading', { name: 'New to PICKLE?' }, WAIT)).toBeInTheDocument()
    expect(screen.getByText(/keeps others from playing as you/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create a profile' })).toHaveAttribute('href', '/create-profile')
  })

  it('a device with players shows their tiles, not the explanation', async () => {
    const p = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🥒', pin: '123456' })
    at('/profiles')
    const tile = await screen.findByRole('link', { name: /kean/i }, WAIT)
    expect(tile).toHaveAttribute('href', `/login/${p.id}`)
    expect(screen.queryByRole('heading', { name: 'New to PICKLE?' })).not.toBeInTheDocument()
  })

  it('search results are a list of players found', async () => {
    const p = await createLocalPlayer(db, { display_name: 'Mariel', avatar: '🦊', pin: '123456' })
    at('/profiles')
    await userEvent.type(await screen.findByLabelText('Your name', {}, WAIT), 'Mar')
    const list = await screen.findByRole('list', { name: 'Players found' }, WAIT)
    expect(within(list).getByRole('link', { name: /mariel/i })).toHaveAttribute('href', `/login/${p.id}`)
  })

  it('the PIN screen names the player and offers Not you?', async () => {
    const p = await createLocalPlayer(db, { display_name: 'Jay', avatar: '🐯', pin: '123456' })
    at(`/login/${p.id}`)
    expect(await screen.findByRole('heading', { name: 'Jay' }, WAIT)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Not you?' })).toHaveAttribute('href', '/profiles')
  })

  it('a wrong PIN shows why, clears the dots and lets you try again right away', async () => {
    const user = userEvent.setup()
    const p = await createLocalPlayer(db, { display_name: 'Jay', avatar: '🐯', pin: '123456' })
    at(`/login/${p.id}`)
    await screen.findByRole('heading', { name: 'Jay' }, WAIT)
    for (const d of '000000') await user.click(screen.getByRole('button', { name: d }))
    expect(await screen.findByRole('alert', {}, WAIT)).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'PIN: 0 of 6 digits entered' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: '1' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('status', { name: 'PIN: 1 of 6 digits entered' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete last digit' }))
    expect(screen.getByRole('status', { name: 'PIN: 0 of 6 digits entered' })).toBeInTheDocument()
  })

  it('create profile has a kit header with a way back', async () => {
    at('/create-profile')
    expect(await screen.findByRole('heading', { name: 'Create your profile' }, WAIT)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Profiles' })).toHaveAttribute('href', '/profiles')
  })
})
