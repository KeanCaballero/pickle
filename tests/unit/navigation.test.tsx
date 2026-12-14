import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalPlayer } from '../../src/db/repo'
import { db } from '../../src/db/schema'

beforeAll(() => {
  window.matchMedia ??= ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  const me = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🥒', pin: '123456' })
  localStorage.setItem('pickle.session.player_id', me.id)
})

function Where() {
  const l = useLocation()
  return <output aria-label="where">{l.pathname + l.search}</output>
}
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <Where />
    </MemoryRouter>,
  )
const WAIT = { timeout: 30_000 }

describe('navigation (M9)', () => {
  it('shows Home, Play, Groups, Rankings, Me and marks the current one', async () => {
    open('/home')
    const nav = await screen.findByRole('navigation', { name: 'Primary' }, WAIT)
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Home', 'Play', 'Groups', 'Rankings', 'Me'])
    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
  })

  it.each([
    ['/profile', '/me'],
    ['/players', '/groups'],
    ['/matches/new', '/play'],
    ['/matches/new?group=g1', '/play?group=g1'],
    ['/matches/new/pick', '/play/pick'],
  ])('old link %s lands on %s', async (from, to) => {
    open(from)
    await waitFor(() => expect(screen.getByLabelText('where')).toHaveTextContent(new RegExp(`^${to.replace('?', '\\?')}$`)), WAIT)
  })

  it('Play stays selected on the pick-teams step, Me on match history', async () => {
    const { unmount } = open('/play/pick')
    const nav = await screen.findByRole('navigation', { name: 'Primary' }, WAIT)
    expect(within(nav).getByRole('link', { name: 'Play' })).toHaveAttribute('aria-current', 'page')
    unmount()
    open('/matches')
    const nav2 = await screen.findByRole('navigation', { name: 'Primary' }, WAIT)
    expect(within(nav2).getByRole('link', { name: 'Me' })).toHaveAttribute('aria-current', 'page')
  })

  it('Me has an Appearance setting that switches the theme', async () => {
    const user = userEvent.setup()
    open('/me')
    const group = await screen.findByRole('radiogroup', { name: 'Appearance' }, WAIT)
    await user.click(within(group).getByRole('radio', { name: 'Light' }))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('pickle.theme')).toBe('light')
  })

  it.each(['/home', '/play', '/groups', '/rankings', '/me'])('%s has exactly one h1', { timeout: 60_000 }, async (path) => {
    open(path)
    await screen.findByRole('navigation', { name: 'Primary' }, WAIT)
    await screen.findAllByRole('heading', { level: 1 }, WAIT)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})
