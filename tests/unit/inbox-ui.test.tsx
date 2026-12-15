import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { demoGames } from '../../src/app/gameStore'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
const id: Record<string, string> = {}
const WAIT = { timeout: 30_000 }
let groupId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Mariel', 'Mark', 'Jay']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })).id
  for (const n of ['Mariel', 'Mark', 'Jay']) await joinLocalGroup(db, groupId, id[n]!)
  const m = await startMatch(db, {
    group_id: groupId,
    scorer_id: id.Mariel!,
    format: 'doubles',
    target_points: 11,
    win_by: 2,
    teams: { A: [id.Kean!, id.Mariel!], B: [id.Mark!, id.Jay!] },
  })
  await enterFinalScore(db, m.id, id.Mariel!, { A: 11, B: 5 })
  localStorage.setItem(SESSION_KEY, id.Mark!)
  const r = await demoGames.post({
    groupId,
    startsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
    tz: 'Asia/Manila',
    place: 'Rizal courts',
    note: '',
    cap: null,
  })
  if (!r.ok) throw new Error(r.error)
  localStorage.setItem(SESSION_KEY, id.Kean!)
})

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

describe('Inbox (M16)', { timeout: 90_000 }, () => {
  it('lists personal items, marks one read, filters to Unread, and marks all read', async () => {
    const user = userEvent.setup()
    at('/inbox')
    const list = await screen.findByLabelText('Inbox items', {}, WAIT)
    expect(await within(list).findByText('Mark invited you to a game', {}, WAIT)).toBeInTheDocument()
    expect(within(list).getByText('Kean & Mariel beat Mark & Jay 11–5')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mark Mark invited you to a game read' }))
    await user.click(screen.getByRole('radio', { name: /Unread/ }))
    expect(within(list).queryByText('Mark invited you to a game')).toBeNull()
    expect(within(list).getByText('Kean & Mariel beat Mark & Jay 11–5')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mark all read' }))
    expect(await screen.findByText('You are all caught up.', {}, WAIT)).toBeInTheDocument()
  })

  it('dismisses an item and navigates from Activity to Inbox', async () => {
    const user = userEvent.setup()
    at('/activity')
    await user.click(await screen.findByRole('link', { name: /Inbox/ }, WAIT))
    const list = await screen.findByLabelText('Inbox items', {}, WAIT)
    expect(await within(list).findByText('Mark invited you to a game', {}, WAIT)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Dismiss Mark invited you to a game' }))
    expect(within(list).queryByText('Mark invited you to a game')).toBeNull()
  })
})
