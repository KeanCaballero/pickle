import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { validateProfile } from '../../src/pages/CreateProfilePage'

beforeAll(() => {
  // jsdom lacks these browser APIs used by the landing page.
  globalThis.IntersectionObserver ??= class {
    observe() {}
    disconnect() {}
    unobserve() {}
    takeRecords() { return [] }
    root = null
    rootMargin = ''
    thresholds = []
  } as unknown as typeof IntersectionObserver
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )

describe('landing', () => {
  it('renders the hero headline and demo banner', async () => {
    at('/')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/score every rally\.\s*track every rank\./i)
    expect(screen.getByRole('note')).toHaveTextContent(/demo mode/i)
  })

  it('Open PICKLE goes to /profiles', { timeout: 35_000 }, async () => {
    at('/')
    const links = await screen.findAllByRole('link', { name: /open pickle/i })
    await userEvent.click(links[0]!)
    expect(await screen.findByRole('heading', { name: /who's playing/i }, { timeout: 25_000 })).toBeInTheDocument()
  })
})

describe('protected routes', () => {
  it.each(['/home', '/matches', '/matches/new', '/rankings'])('%s redirects to /profiles when signed out', { timeout: 35_000 }, async (path) => {
    localStorage.clear()
    at(path)
    expect(await screen.findByRole('heading', { name: /who's playing/i }, { timeout: 25_000 })).toBeInTheDocument()
  })
})

describe('create profile validation', () => {
  const ok = { name: 'Kean', avatar: '🦊', pin: '123456', confirm: '123456' }
  it('accepts a valid form', () => expect(validateProfile(ok)).toEqual({}))
  it('requires a 6-digit PIN', () => {
    expect(validateProfile({ ...ok, pin: '12345', confirm: '12345' }).pin).toBeTruthy()
    expect(validateProfile({ ...ok, pin: '12a456', confirm: '12a456' }).pin).toBeTruthy()
  })
  it('requires matching confirmation', () => expect(validateProfile({ ...ok, confirm: '654321' }).confirm).toBeTruthy())
  it('has no group code field (you join or start a group after sign-up)', () => {
    at('/create-profile')
    expect(screen.queryByLabelText(/group code/i)).not.toBeInTheDocument()
  })
  it('requires a name and avatar', () => {
    const e = validateProfile({ ...ok, name: ' ', avatar: '' })
    expect(e.name).toBeTruthy()
    expect(e.avatar).toBeTruthy()
  })

  it('shows inline errors when submitted empty', async () => {
    at('/create-profile')
    await userEvent.click(screen.getByRole('button', { name: /create profile/i }))
    expect(screen.getByText(/PIN must be exactly 6 digits/i)).toBeInTheDocument()
    expect(screen.queryByText(/enter the group/i)).not.toBeInTheDocument()
  })

  it('toggles PIN and Confirm PIN visibility when clicking the eye buttons', async () => {
    at('/create-profile')
    const pinInput = screen.getByLabelText('6-digit PIN')
    const confirmInput = screen.getByLabelText('Confirm PIN')
    expect(pinInput).toHaveAttribute('type', 'password')
    expect(confirmInput).toHaveAttribute('type', 'password')

    const togglePin = screen.getByRole('button', { name: 'Show PIN' })
    expect(togglePin).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(togglePin)
    expect(pinInput).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Hide PIN' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Hide PIN' }))
    expect(pinInput).toHaveAttribute('type', 'password')

    const toggleConfirm = screen.getByRole('button', { name: 'Show confirm PIN' })
    await userEvent.click(toggleConfirm)
    expect(confirmInput).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: 'Hide confirm PIN' }))
    expect(confirmInput).toHaveAttribute('type', 'password')
  })
})
