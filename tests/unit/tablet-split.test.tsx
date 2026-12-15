import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const id: Record<string, string> = {}
let groupId = ''
const WAIT = { timeout: 30_000 }
let search = ''
function Spy() { search = useLocation().search; return null }
const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /><Spy /></MemoryRouter>)

function screenWidth(wide: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('min-width: 768px') ? wide : false, media: q,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  }))
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Mariel', 'Mark', 'Jay']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Sunday Crew', created_by: id.Kean! })).id
  for (const n of ['Mariel', 'Mark', 'Jay']) await joinLocalGroup(db, groupId, id[n]!)
  const m = await startMatch(db, { group_id: groupId, scorer_id: id.Kean!, format: 'doubles', target_points: 11, win_by: 2, teams: { A: [id.Kean!, id.Mariel!], B: [id.Mark!, id.Jay!] } })
  await enterFinalScore(db, m.id, id.Kean!, { A: 11, B: 5 })
  localStorage.setItem('pickle.session.player_id', id.Kean!)
})
afterEach(() => vi.unstubAllGlobals())

/** A screen whose width can change mid-test, like a tablet turning. */
function turnableScreen(wide: boolean) {
  const listeners = new Set<() => void>()
  vi.stubGlobal('matchMedia', (q: string) => ({
    get matches() { return q.includes('min-width: 768px') ? wide : false }, media: q,
    addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f),
    addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  }))
  return (next: boolean) => act(() => { wide = next; for (const f of listeners) f() })
}

describe('Tablet list + detail (M9 Part 4)', { timeout: 90_000 }, () => {
  it('wide /groups/:id: the groups list sits beside the group, its row marked', async () => {
    screenWidth(true)
    at(`/groups/${groupId}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sunday Crew' }, WAIT)).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Your groups' }, WAIT)
    expect(within(list).getByRole('link', { name: /Sunday Crew/ })).toHaveAttribute('aria-current', 'page')
  })

  it('turning the tablet keeps the open group where you left it', async () => {
    const turn = turnableScreen(true)
    const user = userEvent.setup()
    at(`/groups/${groupId}`)
    await user.click(await screen.findByRole('tab', { name: 'Members' }, WAIT))
    turn(false)
    expect(screen.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true')
    turn(true)
    expect(screen.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByRole('list', { name: 'Your groups' }, WAIT)).toBeInTheDocument()
  })

  it('wide /groups with nothing picked asks you to pick a group', async () => {
    screenWidth(true)
    at('/groups')
    expect(await screen.findByText('Pick a group', {}, WAIT)).toBeInTheDocument()
    expect(await screen.findAllByRole('heading', { level: 1 }, WAIT)).toHaveLength(1)
    expect(await screen.findByRole('list', { name: 'Your groups' }, WAIT)).toBeInTheDocument()
  })

  it('wide /rankings: the top player shows beside the list; tapping another shows them', async () => {
    screenWidth(true)
    at(`/rankings?group=${groupId}`)
    // The pane re-mounts when the group's board replaces the Overall one, so look it up fresh each try.
    await waitFor(() => {
      expect(within(screen.getByRole('region', { name: 'Player' })).getByRole('heading', { level: 2 })).toBeInTheDocument()
    }, WAIT)
    // Wait for the group's board (the Overall board shows while your groups load).
    const jayRow = await waitFor(() => {
      const row = within(screen.getByRole('tabpanel')).getAllByRole('link').find((a) => a.getAttribute('href') === `/rankings?group=${groupId}&player=${id.Jay}`)
      expect(row).toBeTruthy()
      return row!
    }, WAIT)
    await userEvent.click(jayRow)
    expect(await within(await screen.findByRole('region', { name: 'Player' }, WAIT)).findByRole('heading', { level: 2, name: 'Jay' }, WAIT)).toBeInTheDocument()
    expect(search).toContain(`player=${id.Jay}`)
  })

  it('narrow /rankings: rows still open the player page', async () => {
    screenWidth(false)
    at(`/rankings?group=${groupId}`)
    expect(await screen.findByRole('link', { name: /Jay/ }, WAIT)).toHaveAttribute('href', `/players/${id.Jay}`)
    expect(screen.queryByRole('region', { name: 'Player' })).not.toBeInTheDocument()
  })
})
