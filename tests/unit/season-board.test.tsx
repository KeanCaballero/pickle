import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db, type MatchRow } from '../../src/db/schema'
import { seasonLabel, seasonOf, seasonStart } from '../../src/domain/seasons'

const WAIT = { timeout: 30_000 }
const id: Record<string, string> = {}
let groupId = ''
const thisSeason = seasonOf(new Date().toISOString())
const lastSeason = seasonOf(new Date(seasonStart(thisSeason).getTime() - 20 * 86_400_000).toISOString())

/** Five finished singles in the last season: Mariel beats Mark every time. */
async function seedLastSeason() {
  const base = seasonStart(lastSeason).getTime() + 10 * 86_400_000
  for (let i = 0; i < 5; i++) {
    const finished = new Date(base + i * 86_400_000).toISOString()
    const m: MatchRow = {
      id: `old-${i}`, group_id: groupId, number: i + 1, created_by: id.Mariel!, scorer_id: id.Mariel!, format: 'singles', status: 'completed',
      target_points: 11, win_by: 2, score_a: 11, score_b: 4, winner: 'A', location: null, notes: null,
      created_at: finished, started_at: finished, finished_at: finished, sync_status: 'synced',
    }
    await db.matches.put(m)
    await db.match_players.bulkPut([
      { match_id: m.id, player_id: id.Mariel!, team: 'A', position: 0 },
      { match_id: m.id, player_id: id.Mark!, team: 'B', position: 0 },
    ])
  }
}

async function playThisSeason() {
  const m = await startMatch(db, { group_id: groupId, scorer_id: id.Kean!, format: 'singles', target_points: 11, win_by: 2, teams: { A: [id.Kean!], B: [id.Mark!] } })
  await enterFinalScore(db, m.id, id.Kean!, { A: 11, B: 7 })
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Mariel', 'Mark', 'Lea']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })).id
  for (const n of ['Mariel', 'Mark', 'Lea']) await joinLocalGroup(db, groupId, id[n]!)
  localStorage.setItem('pickle.session.player_id', id.Kean!)
})

const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
const board = async () => within((await screen.findAllByRole('list', {}, WAIT)).find((l) => l.tagName === 'OL')!)
const names = (ol: ReturnType<typeof within>) => ol.getAllByRole('link').map((a: HTMLElement) => a.textContent ?? '')

describe('Seasons on group rankings (M13)', { timeout: 90_000 }, () => {
  it('opens on this season: only this season’s matches count, past champions listed below', async () => {
    await seedLastSeason()
    await playThisSeason()
    at(`/rankings?group=${groupId}`)
    const picker = await screen.findByRole('combobox', { name: 'Season' }, WAIT)
    expect(picker).toHaveDisplayValue(`This season (${seasonLabel(thisSeason)})`)
    expect(screen.getByText(/Season PickleRank/)).toBeInTheDocument()
    const ranked = names(await board())
    expect(ranked).toHaveLength(2)
    expect(ranked[0]).toMatch(/Kean/)
    expect(ranked.join()).not.toMatch(/Mariel/)

    const past = within(screen.getByRole('region', { name: 'Past seasons' }))
    expect(past.getByRole('button', { name: new RegExp(`${seasonLabel(lastSeason)}.*Mariel`) })).toBeInTheDocument()
  })

  it('a past season shows its champion and final standings, without "Not ranked yet"', async () => {
    await seedLastSeason()
    const user = userEvent.setup()
    at(`/rankings?group=${groupId}`)
    await user.click(await screen.findByRole('button', { name: new RegExp(seasonLabel(lastSeason)) }, WAIT))
    expect(screen.getByRole('combobox', { name: 'Season' })).toHaveDisplayValue(seasonLabel(lastSeason))
    expect(screen.getByRole('heading', { name: /Champion/ })).toBeInTheDocument()
    expect(screen.getByText('Mariel', { selector: '[data-champion] *' })).toBeInTheDocument()
    expect(screen.queryByText('Not ranked yet')).not.toBeInTheDocument()
    expect(names(await board()).map((n: string) => n.replace(/[^A-Za-z]/g, '').slice(0, 4))).toEqual(['Mari', 'Mark'])
  })

  it('All time counts every match', async () => {
    await seedLastSeason()
    await playThisSeason()
    const user = userEvent.setup()
    at(`/rankings?group=${groupId}`)
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Season' }, WAIT), 'All time')
    expect(names(await board())).toHaveLength(3)
    expect(screen.queryByText(/Season PickleRank/)).not.toBeInTheDocument()
  })

  it('a new season with no matches says so and how long it runs', async () => {
    await seedLastSeason()
    at(`/rankings?group=${groupId}`)
    expect(await screen.findByText('No matches this season yet.', {}, WAIT)).toBeInTheDocument()
    expect(screen.getByText(/everyone starts at 1000/)).toBeInTheDocument()
  })
})
