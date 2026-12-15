import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { appendEvent, createLocalGroup, createLocalPlayer, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db, type PlayerRow } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
let p: Record<string, PlayerRow> = {}
let gid = ''

async function seedPlayers() {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  p = {}
  for (const name of ['Kean', 'Alex', 'Mark', 'Jay', 'Zoe']) {
    p[name] = await createLocalPlayer(db, { display_name: name, avatar: '🥒', pin: '123456' })
  }
  const g = await createLocalGroup(db, { name: 'Crew', created_by: p.Kean!.id })
  gid = g.id
  for (const name of ['Alex', 'Mark', 'Jay', 'Zoe']) await joinLocalGroup(db, gid, p[name]!.id)
  localStorage.setItem(SESSION_KEY, p.Kean!.id)
}

/** Kean + Alex beat Mark + Jay 2–0 (game to 2, win by 2). */
async function playDoubles() {
  const m = await startMatch(db, {
    group_id: gid, scorer_id: p.Kean!.id, format: 'doubles', target_points: 2, win_by: 2,
    teams: { A: [p.Kean!.id, p.Alex!.id], B: [p.Mark!.id, p.Jay!.id] },
  })
  for (let i = 0; i < 2; i++) await appendEvent(db, m.id, p.Kean!.id, { type: 'RALLY_WON', data: { team: 'A' } })
  expect(await appendEvent(db, m.id, p.Kean!.id, { type: 'MATCH_FINISHED', data: {} })).not.toBeNull()
  return m
}

const at = (path: string) =>
  render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)

beforeEach(seedPlayers)

describe('Rankings', () => {
  it('shows an empty state before any match finishes', async () => {
    at('/rankings')
    expect(await screen.findByText(/no one is ranked yet/i)).toBeInTheDocument()
  })

  it('a group tab ranks that group by PickleRank and lists members not ranked yet', async () => {
    await playDoubles()
    const user = userEvent.setup()
    at('/rankings')
    await user.click(await screen.findByRole('tab', { name: 'Crew' }))
    expect(await screen.findByText('4 ranked')).toBeInTheDocument()
    expect(screen.getAllByLabelText('PickleRank 1016')).toHaveLength(2)
    expect(screen.getAllByLabelText('PickleRank 984')).toHaveLength(2)
    const links = screen.getAllByRole('link').map((a) => a.textContent ?? '')
    const firstLoser = links.findIndex((t) => /mark|jay/i.test(t))
    const lastWinner = Math.max(...links.map((t, i) => (/kean|alex/i.test(t) && /1016/.test(t) ? i : -1)))
    expect(lastWinner).toBeLessThan(firstLoser)
    const unranked = screen.getByRole('heading', { name: /not ranked yet/i }).parentElement!
    expect(within(unranked).getByText('Zoe')).toBeInTheDocument()
  })

  it('Overall counts every group; a group tab only its own', async () => {
    await playDoubles()
    const liam = await createLocalPlayer(db, { display_name: 'Liam', avatar: '🎾', pin: '123456' })
    const weekend = await createLocalGroup(db, { name: 'Weekend', created_by: p.Zoe!.id })
    await joinLocalGroup(db, weekend.id, liam.id)
    const m = await startMatch(db, {
      group_id: weekend.id, scorer_id: p.Zoe!.id, format: 'singles', target_points: 2, win_by: 2,
      teams: { A: [p.Zoe!.id], B: [liam.id] },
    })
    for (let i = 0; i < 2; i++) await appendEvent(db, m.id, p.Zoe!.id, { type: 'RALLY_WON', data: { team: 'A' } })
    await appendEvent(db, m.id, p.Zoe!.id, { type: 'MATCH_FINISHED', data: {} })

    const user = userEvent.setup()
    at('/rankings')
    expect(await screen.findByRole('tab', { name: 'Overall', selected: true })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /liam/i })).toHaveAttribute('href', `/players/${liam.id}`)
    expect(screen.getByText('6 ranked')).toBeInTheDocument()
    await user.click(await screen.findByRole('tab', { name: 'Crew' }))
    expect(await screen.findByText('4 ranked')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /liam/i })).toBeNull()
  })
})

describe('Player profile', () => {
  it('shows overall rating, record and rating change per match, tagged with its group', async () => {
    await playDoubles()
    at(`/players/${p.Alex!.id}`)
    expect(await screen.findByRole('heading', { name: 'Alex' })).toBeInTheDocument()
    expect(await screen.findByText(/#1 overall · PickleRank/)).toBeInTheDocument()
    expect(screen.getByLabelText('PickleRank 1016')).toBeInTheDocument()
    const history = (await screen.findByRole('heading', { name: /match history/i })).closest('section')!
    expect(await within(history).findByText('+16')).toBeInTheDocument()
    expect(within(history).getByText(/beat mark & jay/i)).toBeInTheDocument()
    expect(within(history).getByText('Crew')).toBeInTheDocument()
  })

  it('shows an empty history for a player with no games', async () => {
    at(`/players/${p.Zoe!.id}`)
    expect(await screen.findByText(/no finished matches yet/i)).toBeInTheDocument()
    expect(screen.getByText(/not ranked yet · PickleRank/i)).toBeInTheDocument()
  })

  it('shows "You vs" only for players you have met', async () => {
    await playDoubles()
    const { unmount } = at(`/players/${p.Mark!.id}`)
    const vs = await screen.findByRole('region', { name: 'You vs Mark' })
    expect(within(vs).getByText('Against')).toBeInTheDocument()
    expect(within(vs).getByText('1–0')).toBeInTheDocument()
    unmount()
    at(`/players/${p.Zoe!.id}`)
    await screen.findByRole('heading', { name: 'Zoe' })
    await screen.findByText(/no finished matches yet/i)
    expect(screen.queryByRole('region', { name: /you vs/i })).toBeNull()
  })

  it('lists their groups with rank, and rivals', async () => {
    await playDoubles()
    at(`/players/${p.Jay!.id}`)
    const groups = (await screen.findByRole('heading', { name: 'Groups' })).parentElement!
    expect(await within(groups).findByText('Crew')).toBeInTheDocument()
    expect(within(groups).getByText('#3')).toBeInTheDocument()
    const rivals = (await screen.findByRole('heading', { name: 'Rivals' })).parentElement!
    expect(await within(rivals).findByText('Kean')).toBeInTheDocument()
    expect(within(rivals).getByText('Alex')).toBeInTheDocument()
  })
})

describe('Home', () => {
  it('shows my overall rating, a card per group with my rank, and recent matches tagged by group', async () => {
    await playDoubles()
    at('/home')
    const overall = await screen.findByRole('link', { name: /overall/i })
    expect(within(overall).getByText('1016')).toBeInTheDocument()
    const mine = (await screen.findByRole('heading', { name: /your groups/i })).parentElement!
    const card = await within(mine).findByRole('link', { name: /crew/i })
    expect(card).toHaveAttribute('href', `/groups/${gid}`)
    expect(within(card).getByText('#2')).toBeInTheDocument()
    const recent = (await screen.findByRole('heading', { name: /recent games/i })).closest('section')!
    expect(within(recent).getByText(/beat mark & jay/i)).toBeInTheDocument()
    expect(within(recent).getByText('Crew')).toBeInTheDocument()
  })

  it('keeps my matches from a group I left', async () => {
    await playDoubles()
    // what a pull leaves behind after leaving: the matches, but not the group
    await db.groups.delete(gid)
    await db.group_members.where('group_id').equals(gid).delete()
    at('/home')
    const recent = (await screen.findByRole('heading', { name: /recent games/i })).closest('section')!
    expect(within(recent).getByText(/beat mark & jay/i)).toBeInTheDocument()
    expect(within(recent).getByText('Former group')).toBeInTheDocument()
  })
})

describe('Group page', () => {
  it('shows host tools to the host only', async () => {
    const user = userEvent.setup()
    const { unmount } = at(`/groups/${gid}`)
    expect(await screen.findByRole('heading', { name: 'Crew' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Members' }))
    expect(await screen.findByRole('button', { name: /rename group/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove Alex' })).toBeInTheDocument()
    unmount()

    localStorage.setItem(SESSION_KEY, p.Alex!.id)
    at(`/groups/${gid}`)
    await user.click(await screen.findByRole('tab', { name: 'Members' }))
    expect(await screen.findByText('Host')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /rename group/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^remove/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /make .* host/i })).toBeNull()
  })

  it('lets a member leave after confirming', async () => {
    localStorage.setItem(SESSION_KEY, p.Alex!.id)
    const user = userEvent.setup()
    at(`/groups/${gid}`)
    await user.click(await screen.findByRole('button', { name: 'Leave group' }))
    const sheet = await screen.findByRole('dialog', { name: 'Leave Crew?' })
    await user.click(within(sheet).getByRole('button', { name: 'Leave' }))
    await waitFor(async () => expect(await db.group_members.get([gid, p.Alex!.id])).toBeUndefined())
  })

  it('stops the last host leaving while others remain', async () => {
    const user = userEvent.setup()
    at(`/groups/${gid}`)
    await user.click(await screen.findByRole('button', { name: 'Leave group' }))
    expect(await screen.findByText('Make someone else host first.')).toBeInTheDocument()
    expect(await db.group_members.get([gid, p.Kean!.id])).toBeDefined()
  })

  it('shows the best duo once a pair has played 3 games together', async () => {
    for (let i = 0; i < 3; i++) await playDoubles()
    at(`/groups/${gid}`)
    const panel = await screen.findByRole('tabpanel')
    const duos = await within(panel).findByRole('region', { name: 'Best duos' })
    expect(within(duos).getAllByRole('listitem')[0]).toHaveTextContent(/Alex \+ Kean.*3–0/)
    expect(screen.queryByRole('heading', { name: 'Best duo' })).toBeNull()
  })

  it('has Invite in the header, opening the code in a sheet, and five tabs with a panel', async () => {
    const user = userEvent.setup()
    at(`/groups/${gid}`)
    await user.click(await screen.findByRole('button', { name: 'Invite' }))
    const sheet = await screen.findByRole('dialog', { name: 'Invite players' })
    expect(within(sheet).getByRole('button', { name: 'Show group code' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Rankings', 'Games', 'Matches', 'Tournaments', 'Members'])
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'group-rankings')
  })
})

describe('Match detail', () => {
  it('shows each player’s rating change once the match is final', async () => {
    const m = await playDoubles()
    at(`/matches/${m.id}`)
    expect(await screen.findAllByLabelText('PickleRank up 16')).toHaveLength(2)
    expect(screen.getAllByLabelText('PickleRank down 16')).toHaveLength(2)
  })
})

describe('Groups list', () => {
  it('lists my groups with member counts and lets me join or start another', async () => {
    const user = userEvent.setup()
    at('/groups')
    const nav = await screen.findByRole('navigation', { name: 'Primary' })
    expect(within(nav).getByRole('link', { name: 'Groups' })).toHaveAttribute('href', '/groups')
    const crew = await screen.findByRole('link', { name: /crew/i })
    expect(crew).toHaveAttribute('href', `/groups/${gid}`)
    expect(await within(crew).findByText(/No games yet · 5 members · You host/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /join or start a group/i }))
    const sheet = await screen.findByRole('dialog', { name: /join or start a group/i })
    expect(within(sheet).getByRole('button', { name: /join with a code/i })).toBeInTheDocument()
  })

  it('shows when the last game was', async () => {
    await playDoubles()
    at('/groups')
    const crew = await screen.findByRole('link', { name: /crew/i })
    expect(await within(crew).findByText(/^Last game .+ · 5 members · You host$/)).toBeInTheDocument()
  })
})
