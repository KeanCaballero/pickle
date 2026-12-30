import { renderHook, waitFor } from '@testing-library/react'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildLeague, useGroupLeague } from '../../src/app/league'
import { db, type GroupMemberRow, type GroupRow, type MatchPlayerRow, type MatchRow, type PlayerRow } from '../../src/db/schema'
import { makeOverall } from '../../src/sync/overall'

async function seedDemoData() {
  const players: PlayerRow[] = Array.from({ length: 6 }, (_, i) => ({
    id: `p${i + 1}`,
    display_name: `Player ${i + 1}`,
    avatar: `P${i + 1}`,
    created_at: `2026-12-0${i + 1}T10:00:00.000Z`,
  }))
  const groups: GroupRow[] = [
    { id: 'g1', name: 'Group 1', created_by: 'p1', created_at: '2026-12-01T10:00:00.000Z' },
    { id: 'g2', name: 'Group 2', created_by: 'p1', created_at: '2026-12-01T10:00:00.000Z' },
    { id: 'g3', name: 'Group 3', created_by: 'p1', created_at: '2026-12-01T10:00:00.000Z' },
  ]
  const members: GroupMemberRow[] = groups.flatMap((g) =>
    players.map((p, idx) => ({
      group_id: g.id,
      player_id: p.id,
      role: idx === 0 ? ('host' as const) : ('member' as const),
      joined_at: '2026-12-01T10:00:00.000Z',
    })),
  )
  const matches: MatchRow[] = []
  const roster: MatchPlayerRow[] = []
  for (let i = 0; i < 12; i++) {
    const gid = groups[i % 3]!.id
    const mid = `m${i + 1}`
    matches.push({
      id: mid,
      group_id: gid,
      number: i + 1,
      created_by: 'p1',
      scorer_id: 'p1',
      format: 'singles',
      status: 'completed',
      target_points: 11,
      win_by: 2,
      score_a: 11,
      score_b: 7,
      winner: i % 2 === 0 ? 'A' : 'B',
      location: null,
      notes: null,
      created_at: `2026-12-10T10:${String(i).padStart(2, '0')}:00.000Z`,
      started_at: `2026-12-10T10:${String(i).padStart(2, '0')}:00.000Z`,
      finished_at: `2026-12-10T10:${String(i).padStart(2, '0')}:30.000Z`,
      sync_status: 'synced',
    })
    roster.push(
      { match_id: mid, player_id: 'p1', team: 'A', position: 0 },
      { match_id: mid, player_id: `p${(i % 5) + 2}`, team: 'B', position: 0 },
    )
  }

  await db.transaction('rw', [db.players, db.groups, db.group_members, db.matches, db.match_players], async () => {
    await db.players.bulkPut(players)
    await db.groups.bulkPut(groups)
    await db.group_members.bulkPut(members)
    await db.matches.bulkPut(matches)
    await db.match_players.bulkPut(roster)
  })
  return { players, matches, roster }
}

describe('Task 4: Indexed queries and linear-time league/activity helpers', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await db.delete()
  })

  it('useGroupLeague avoids full-table match_players.toArray() scans', async () => {
    await seedDemoData()
    const fullScanSpy = vi.spyOn(db.match_players, 'toArray')

    const { result } = renderHook(() => useGroupLeague('g1'))
    await waitFor(() => expect(result.current).toBeDefined())

    expect(result.current!.league.completed.length).toBe(4)
    expect(fullScanSpy).not.toHaveBeenCalled()
  })

  it('localPlayerGroups avoids N+1 db.groups.get() loops and matches buildLeague ratings', async () => {
    const { players, matches, roster } = await seedDemoData()
    const getSpy = vi.spyOn(db.groups, 'get')
    const bulkGetSpy = vi.spyOn(db.groups, 'bulkGet')

    const api = makeOverall(db, null)
    const res = await api.fetchPlayerGroups('p1')

    expect(getSpy).not.toHaveBeenCalled()
    expect(bulkGetSpy).toHaveBeenCalled()
    expect(res.data).toHaveLength(3)

    const g1Matches = matches.filter((m) => m.group_id === 'g1')
    const expectedG1 = buildLeague(players, g1Matches, roster)
    const g1Entry = res.data!.find((g) => g.groupId === 'g1')
    expect(g1Entry?.rating).toBe(expectedG1.ratingOf('p1'))
  })

  it('buildLeague computes accurate ratings, deltas, and records across many matches', () => {
    const players: PlayerRow[] = Array.from({ length: 10 }, (_, i) => ({
      id: `p${i}`,
      display_name: `P${i}`,
      avatar: `P${i}`,
      created_at: '2026-12-01T00:00:00.000Z',
    }))
    const matches: MatchRow[] = []
    const roster: MatchPlayerRow[] = []
    for (let i = 0; i < 50; i++) {
      const mid = `m${i}`
      matches.push({
        id: mid,
        group_id: 'g1',
        number: i + 1,
        created_by: 'p0',
        scorer_id: 'p0',
        format: 'singles',
        status: 'completed',
        target_points: 11,
        win_by: 2,
        score_a: 11,
        score_b: 8,
        winner: i % 3 === 0 ? 'B' : 'A',
        location: null,
        notes: null,
        created_at: `2026-12-01T00:${String(i).padStart(2, '0')}:00.000Z`,
        started_at: `2026-12-01T00:${String(i).padStart(2, '0')}:00.000Z`,
        finished_at: `2026-12-01T00:${String(i).padStart(2, '0')}:30.000Z`,
        sync_status: 'synced',
      })
      roster.push(
        { match_id: mid, player_id: `p${i % 10}`, team: 'A', position: 0 },
        { match_id: mid, player_id: `p${(i + 1) % 10}`, team: 'B', position: 0 },
      )
    }

    const league = buildLeague(players, matches, roster)
    expect(league.completed).toHaveLength(50)
    expect(league.ranked).toHaveLength(10)
    const p0 = league.recordOf('p0')
    expect(p0.wins + p0.losses).toBe(10)
  })
})
