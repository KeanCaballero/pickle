import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalGroup, createLocalPlayer, enterFinalScore, joinLocalGroup, startMatch } from '../../src/db/repo'
import { db } from '../../src/db/schema'

const id: Record<string, string> = {}
let groupId = ''

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  localStorage.clear()
  for (const n of ['Kean', 'Mariel', 'Mark', 'Jay', 'Sam']) id[n] = (await createLocalPlayer(db, { display_name: n, avatar: '🥒', pin: '123456' })).id
  groupId = (await createLocalGroup(db, { name: 'Crew', created_by: id.Kean! })).id
  for (const n of ['Mariel', 'Mark', 'Jay', 'Sam']) await joinLocalGroup(db, groupId, id[n]!)
  // Kean+Mariel beat Mark+Jay 3 times; Kean+Sam play once (under 3 games: not listed).
  const games: [string[], string[], number, number][] = [
    [[id.Kean!, id.Mariel!], [id.Mark!, id.Jay!], 11, 4],
    [[id.Kean!, id.Mariel!], [id.Mark!, id.Jay!], 11, 9],
    [[id.Kean!, id.Mariel!], [id.Mark!, id.Jay!], 12, 10],
    [[id.Kean!, id.Sam!], [id.Mark!, id.Jay!], 11, 6],
  ]
  for (const [A, B, a, b] of games) {
    const m = await startMatch(db, { group_id: groupId, scorer_id: id.Kean!, format: 'doubles', target_points: 11, win_by: 2, teams: { A, B }, numbering: 'local' })
    await new Promise((r) => setTimeout(r, 2))
    await enterFinalScore(db, m.id, id.Kean!, { A: a, B: b })
  }
  localStorage.setItem('pickle.session.player_id', id.Kean!)
})

describe('Group page best duos', () => {
  it('lists pairs with 3+ games together, best win rate first', async () => {
    render(<MemoryRouter initialEntries={[`/groups/${groupId}`]}><AppRoutes /></MemoryRouter>)
    const list = await screen.findByRole('region', { name: 'Best duos' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent(/Kean \+ Mariel.*3–0/)
    expect(rows[1]).toHaveTextContent(/Jay \+ Mark.*0–4/)
  })
})
