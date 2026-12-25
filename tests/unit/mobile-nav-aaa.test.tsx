import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { resolveFallbackBack } from '../../src/app/navContext'
import { createLocalGroup, createLocalPlayer, joinLocalGroup } from '../../src/db/repo'
import { db } from '../../src/db/schema'

beforeAll(() => {
  window.matchMedia ??= ((q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia
})

let keanId = ''
let marielId = ''
let groupId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  keanId = (await createLocalPlayer(db, { display_name: 'Kean', avatar: '🥒', pin: '123456' })).id
  marielId = (await createLocalPlayer(db, { display_name: 'Mariel', avatar: '🌊', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Sunday Crew', created_by: keanId })).id
  await joinLocalGroup(db, groupId, marielId)
  localStorage.setItem('pickle.session.player_id', keanId)
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 })
})

afterEach(() => {
  document.body.style.overflow = ''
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

const WAIT = { timeout: 25_000 }

describe('AAA 10-feature Mobile Navigation System', { timeout: 60_000 }, () => {
  it('renders Floating Pill with single Primary nav landmark, animated active icon, and thumb Search orb', async () => {
    open('/home')
    const nav = await screen.findByRole('navigation', { name: 'Primary' }, WAIT)
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Home', 'Play', 'Groups', 'Rankings', 'Me'])
    const homeLink = within(nav).getByRole('link', { name: 'Home' })
    expect(homeLink).toHaveAttribute('aria-current', 'page')
    expect(homeLink.querySelector('svg[data-active="true"]')).not.toBeNull()
    expect(screen.getAllByRole('button', { name: 'Search' }).length).toBeGreaterThanOrEqual(1)
  })

  it('Feature 2: Thumb Search finds live players, groups, and shortcuts, and navigates on pick', async () => {
    const user = userEvent.setup()
    open('/home')
    await screen.findByRole('navigation', { name: 'Primary' }, WAIT)

    // Open via thumb Search orb button
    const searchBtns = screen.getAllByRole('button', { name: 'Search' })
    const thumbBtn = searchBtns.find((b) => b.hasAttribute('data-thumb-search')) ?? searchBtns[0]!
    await user.click(thumbBtn)

    const dialog = await screen.findByRole('dialog', { name: 'Quick search' })
    const input = within(dialog).getByRole('searchbox', { name: /search players/i })
    await user.type(input, 'Mariel')

    const marielBtn = await within(dialog).findByRole('button', { name: /Mariel/i })
    await user.click(marielBtn)

    await waitFor(() => {
      expect(screen.getByLabelText('where')).toHaveTextContent(`/players/${marielId}`)
    })
  })

  it('Feature 2 (keyboard): Ctrl+K opens instant search without animation delay', async () => {
    open('/home')
    await screen.findByRole('navigation', { name: 'Primary' }, WAIT)

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const dialog = await screen.findByRole('dialog', { name: 'Quick search' })
    expect(dialog).toHaveAttribute('data-instant', 'true')

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Quick search' })).toBeNull()
    })
  })

  it('Feature 7: Long-press / contextmenu on a tab opens contextual shortcuts popover', async () => {
    const user = userEvent.setup()
    open('/home')
    const nav = await screen.findByRole('navigation', { name: 'Primary' }, WAIT)
    const groupsTab = within(nav).getByRole('link', { name: 'Groups' })

    fireEvent.contextMenu(groupsTab)
    const menu = await screen.findByRole('menu', { name: 'Groups shortcuts' })
    const crewItem = await within(menu).findByRole('menuitem', { name: /Sunday Crew/i })
    await user.click(crewItem)

    await waitFor(() => {
      expect(screen.getByLabelText('where')).toHaveTextContent(`/groups/${groupId}`)
    })
  })

  it('Feature 8: Bar becomes a menu via handle tap and reveals quick actions & theme control', async () => {
    const user = userEvent.setup()
    open('/home')
    await screen.findByRole('navigation', { name: 'Primary' }, WAIT)

    const handle = screen.getByRole('button', { name: 'Expand navigation menu' })
    await user.click(handle)

    const tray = await screen.findByRole('region', { name: 'Quick navigation menu' })
    expect(within(tray).getByRole('button', { name: /New match/i })).toBeInTheDocument()
    expect(within(tray).getByRole('button', { name: /Sunday Crew/i })).toBeInTheDocument()

    await user.click(within(tray).getByRole('button', { name: /Pick teams/i }))
    await waitFor(() => {
      expect(screen.getByLabelText('where')).toHaveTextContent('/play/pick')
    })
  })

  it('Feature 9: Slide-over side menu opens from header menu trigger and navigates cleanly', async () => {
    const user = userEvent.setup()
    open('/rankings')
    await screen.findByRole('heading', { level: 1, name: 'Rankings' }, WAIT)

    const menuTrigger = screen.getByRole('button', { name: 'Open menu' })
    await user.click(menuTrigger)

    const drawer = await screen.findByRole('dialog', { name: 'Side navigation menu' })
    expect(within(drawer).getByText('Sunday Crew')).toBeInTheDocument()
    await user.click(within(drawer).getByRole('link', { name: /Your games/i }))

    await waitFor(() => {
      expect(screen.getByLabelText('where')).toHaveTextContent('/matches')
    })
  })

  it('Feature 10: Swipe back fallback resolves parent routes cleanly for every sub-page', () => {
    expect(resolveFallbackBack('/groups/g1')).toEqual({ to: '/groups', label: 'Groups' })
    expect(resolveFallbackBack('/groups/g1/games/new')).toEqual({ to: '/groups/g1', label: 'Group' })
    expect(resolveFallbackBack('/players/p2')).toEqual({ to: '/rankings', label: 'Rankings' })
    expect(resolveFallbackBack('/play/pick')).toEqual({ to: '/play', label: 'Roulette' })
    expect(resolveFallbackBack('/matches/m1')).toEqual({ to: '/matches', label: 'Games' })
    expect(resolveFallbackBack('/matches')).toEqual({ to: '/me', label: 'Me' })
    expect(resolveFallbackBack('/inbox')).toEqual({ to: '/activity', label: 'Activity' })
    expect(resolveFallbackBack('/activity')).toEqual({ to: '/home', label: 'Home' })
  })
})
