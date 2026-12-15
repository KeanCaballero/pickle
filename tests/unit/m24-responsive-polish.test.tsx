import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
const WAIT = { timeout: 25_000 }
let keanId = ''
let marielId = ''
let groupId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  keanId = (await createLocalPlayer(db, { display_name: 'Kean', avatar: '👑', pin: '123456' })).id
  marielId = (await createLocalPlayer(db, { display_name: 'Mariel', avatar: '🌊', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: keanId })).id
  await joinLocalGroup(db, groupId, marielId)
  localStorage.setItem(SESSION_KEY, keanId)
})

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

describe('M24 AAA Responsive & Minimal-Scroll Polish', { timeout: 60_000 }, () => {
  it('caps Home live matches to 2 by default and expands all on tap', async () => {
    const user = userEvent.setup()
    for (let i = 0; i < 3; i++) {
      await startMatch(db, {
        group_id: groupId,
        scorer_id: keanId,
        format: 'singles',
        target_points: 11,
        win_by: 2,
        teams: { A: [keanId], B: [marielId] },
      })
    }

    at('/home')
    const liveHeading = await screen.findByRole('heading', { name: 'Live now' }, WAIT)
    const liveSection = liveHeading.closest('section')!
    expect(within(liveSection).getAllByRole('link', { name: /Resume scoring/i })).toHaveLength(2)

    const expand = within(liveSection).getByRole('button', { name: /Show all 3 live/i })
    await user.click(expand)
    expect(within(liveSection).getAllByRole('link', { name: /Resume scoring/i })).toHaveLength(3)

    await user.click(within(liveSection).getByRole('button', { name: /Show fewer/i }))
    expect(within(liveSection).getAllByRole('link', { name: /Resume scoring/i })).toHaveLength(2)
  })

  it('renders the /me quick-jump bar and desktop rail Inbox shortcut', async () => {
    at('/me')
    const nav = await screen.findByRole('navigation', { name: 'Profile sections' }, WAIT)
    for (const label of ['Overview', 'Stats', 'Games', 'Settings']) {
      expect(within(nav).getByRole('button', { name: label })).toBeInTheDocument()
    }
    const primaryNav = screen.getByRole('navigation', { name: 'Primary' })
    expect(within(primaryNav).getByRole('link', { name: /Inbox/i })).toHaveAttribute('href', '/inbox')
  })
})
