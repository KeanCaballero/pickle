import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const SESSION_KEY = 'pickle.session.player_id'
const id: Record<string, string> = {}
let groupId = ''

async function play(results: [number, number][], format: 'doubles' | 'singles' = 'doubles') {
  for (const [a, b] of results) {
    const teams = format === 'doubles' ? { A: [id.Kean!, id.Mariel!], B: [id.Mark!, id.Jay!] } : { A: [id.Kean!], B: [id.Mark!] }
    const m = await startMatch(db, { group_id: groupId, scorer_id: id.Kean!, format, target_points: 11, win_by: 2, teams, numbering: 'local' })
    await new Promise((r) => setTimeout(r, 2))
    await enterFinalScore(db, m.id, id.Kean!, { A: a, B: b })
  }
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Mariel', 'Mark', 'Jay']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })).id
  for (const n of ['Mariel', 'Mark', 'Jay']) await joinLocalGroup(db, groupId, id[n]!)
  localStorage.setItem(SESSION_KEY, id.Kean!)
})

const profile = (who: string) => render(<MemoryRouter initialEntries={[`/players/${id[who]}`]}><AppRoutes /></MemoryRouter>)

describe('profile stats', () => {
  it('stay locked until 5 finished games', async () => {
    await play([[11, 5], [11, 9], [5, 11], [11, 7]])
    profile('Kean')
    const stats = await screen.findByRole('region', { name: 'Stats' }, { timeout: 8000 })
    expect(await within(stats).findByText('Play 1 more game to unlock your stats.')).toBeInTheDocument()
  })

  it('show the rating chart, trend, records and this month once unlocked', async () => {
    await play([[11, 5], [11, 9], [5, 11], [11, 7], [11, 3], [11, 8]])
    profile('Kean')
    const stats = await screen.findByRole('region', { name: 'Stats' }, { timeout: 8000 })
    expect(await within(stats).findByRole('img', { name: /^Rating after each game/ })).toBeInTheDocument()
    expect(within(stats).getByRole('img', { name: /^Win rate over the last 10 games/ })).toBeInTheDocument()
    expect(within(stats).getByText('Longest win streak').nextElementSibling).toHaveTextContent('3')
    const months = within(stats).getByRole('table', { name: 'Monthly' })
    // Empty months are hidden: every game is this month, so header + 1 row.
    expect(within(months).getAllByRole('row')).toHaveLength(2)
    expect(within(months).getByText('5–1')).toBeInTheDocument()
  })

  it('a breakdown (M14): close games, margin, singles vs doubles, partners and rivals', async () => {
    await play([[11, 5], [11, 9], [5, 11], [11, 7], [11, 3], [11, 8]])
    profile('Kean')
    const stats = await screen.findByRole('region', { name: 'Stats' }, { timeout: 8000 })
    const b = within(await within(stats).findByRole('region', { name: 'Breakdown' }))
    const value = (term: string) => b.getByText(term).nextElementSibling
    expect(value('Close games')).toHaveTextContent('1–0')
    expect(value('Average margin')).toHaveTextContent('+2.8')
    expect(value('Doubles')).toHaveTextContent('5–1, 83%')
    expect(value('Singles')).toHaveTextContent('No games')
    expect(within(b.getByRole('list', { name: 'Best partners' })).getByText('Mariel').closest('li')).toHaveTextContent('5–1')
    expect(value('Favourite opponent')).toHaveTextContent(/Mark.*5–1/)
    expect(value('Toughest opponent')).toHaveTextContent('No one yet')
  })

  it('filter by format', async () => {
    const user = userEvent.setup()
    await play([[11, 5], [11, 9], [5, 11], [11, 7], [11, 3], [11, 8]])
    profile('Kean')
    const stats = await screen.findByRole('region', { name: 'Stats' }, { timeout: 8000 })
    const format = await within(stats).findByRole('radiogroup', { name: 'Format' })
    for (const r of within(format).getAllByRole('radio')) expect(r).toHaveClass('min-h-11')
    await user.click(within(format).getByRole('radio', { name: 'Singles' }))
    expect(await within(stats).findByText('No singles games yet.')).toBeInTheDocument()
    await user.click(within(stats).getByRole('radio', { name: 'Doubles' }))
    expect(await within(stats).findByRole('img', { name: /^Rating after each game/ })).toBeInTheDocument()
  })

  it('filter by group shows the rating within that group', async () => {
    const user = userEvent.setup()
    await play([[11, 5], [11, 9], [5, 11], [11, 7], [11, 3], [11, 8]])
    profile('Kean')
    const stats = await screen.findByRole('region', { name: 'Stats' }, { timeout: 8000 })
    await user.selectOptions(await within(stats).findByLabelText('Group'), 'Crew')
    expect(await within(stats).findByRole('img', { name: /^Rating in Crew after each game/ })).toBeInTheDocument()
  })

  it('compare with another player: record against and together, two lines', async () => {
    const user = userEvent.setup()
    await play([[11, 5], [11, 9], [5, 11], [11, 7], [11, 3], [11, 8]])
    profile('Kean')
    const stats = await screen.findByRole('region', { name: 'Stats' }, { timeout: 8000 })
    await user.selectOptions(await within(stats).findByLabelText('Compare with'), 'Mark')
    const vs = await within(stats).findByRole('region', { name: 'Kean vs Mark' })
    expect(within(vs).getByText('Against each other').nextElementSibling).toHaveTextContent('5–1')
    expect(within(vs).getByText('As partners').nextElementSibling).toHaveTextContent('0–0')
    expect(await within(stats).findByRole('img', { name: /Kean and Mark/ })).toBeInTheDocument()
  })

  it('a format filter still plots the real PickleRank: its last point matches the header', async () => {
    const user = userEvent.setup()
    await play([[11, 5], [5, 11], [11, 7], [11, 3], [8, 11]])
    await play([[11, 6]], 'singles')
    profile('Kean')
    const header = await screen.findByLabelText(/^PickleRank \d+$/)
    const now = header.getAttribute('aria-label')!.replace('PickleRank ', '')
    const stats = await screen.findByRole('region', { name: 'Stats' }, { timeout: 8000 })
    await user.click(await within(stats).findByRole('radio', { name: 'Singles' }))
    const chart = (await within(stats).findByRole('img', { name: /^Rating after each game/ })).closest('figure')!
    expect(chart).toHaveTextContent(new RegExp(`Now ${now} · [+−][0-9]+ since first game`))
  })

  it('a group I am not in shows the overall PickleRank at those games', async () => {
    const user = userEvent.setup()
    await play([[11, 5], [5, 11], [11, 7]])
    // Mark's other group, without Kean: Mark wins there last.
    const other = (await createLocalGroup(db, { name: 'Weekday', created_by: id.Mark! })).id
    await joinLocalGroup(db, other, id.Jay!)
    for (const [a, b] of [[11, 4], [11, 6], [9, 11]] as const) {
      const m = await startMatch(db, { group_id: other, scorer_id: id.Mark!, format: 'singles', target_points: 11, win_by: 2, teams: { A: [id.Jay!], B: [id.Mark!] }, numbering: 'local' })
      await new Promise((r) => setTimeout(r, 2))
      await enterFinalScore(db, m.id, id.Mark!, { A: a, B: b })
    }
    // Kean left nothing in Weekday; take him out of it on this phone.
    await db.group_members.where('group_id').equals(other).filter((r) => r.player_id === id.Kean).delete()
    profile('Mark')
    const header = await screen.findByLabelText(/^PickleRank \d+$/)
    const now = header.getAttribute('aria-label')!.replace('PickleRank ', '')
    const stats = await screen.findByRole('region', { name: 'Stats' }, { timeout: 8000 })
    await user.selectOptions(await within(stats).findByLabelText('Group'), 'Weekday')
    expect(within(stats).getByText(/not in this group/)).toBeInTheDocument()
    const chart = (await within(stats).findByRole('img', { name: /^Rating after each game/ })).closest('figure')!
    expect(chart).toHaveTextContent(new RegExp(`Now ${now} · [+−][0-9]+ since first game`))
  })
})
