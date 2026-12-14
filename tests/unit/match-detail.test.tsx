import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

let matchId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  const ids: string[] = []
  for (const n of ['Kean', 'Alex', 'Mark', 'Jay']) ids.push((await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id)
  const g = await createLocalGroup(db, { name: 'Crew', created_by: ids[0]! })
  for (const p of ids.slice(1)) await joinLocalGroup(db, g.id, p)
  const m = await startMatch(db, { group_id: g.id, scorer_id: ids[0]!, format: 'doubles', target_points: 11, win_by: 2, teams: { A: [ids[0]!, ids[1]!], B: [ids[2]!, ids[3]!] }, numbering: 'local' })
  await enterFinalScore(db, m.id, ids[0]!, { A: 11, B: 5 })
  matchId = m.id
  localStorage.setItem('pickle.session.player_id', ids[0]!)
})

describe('match page (M9 Part 2)', { timeout: 60_000 }, () => {
  it('shows the winner and each PickleRank change, with no all-caps team labels', async () => {
    render(<MemoryRouter initialEntries={[`/matches/${matchId}`]}><AppRoutes /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Match #001' }, { timeout: 20_000 })).toBeInTheDocument()
    expect(screen.getByText('Winner')).toBeInTheDocument()
    expect(await screen.findAllByLabelText('PickleRank up 16')).toHaveLength(2)
    expect(screen.getAllByLabelText('PickleRank down 16')).toHaveLength(2)
    expect(screen.queryByText(/^TEAM [AB]/)).toBeNull()
  })
})
