import { describe, expect, it } from 'vitest'
import { buildMatchReplay } from '../../src/domain/replay'
import { buildWeeklyRecap } from '../../src/domain/weeklyRecap'
import type { EventPayload, MatchEvent, MatchStartedData, TeamId } from '../../src/domain/types'

const SINGLES: MatchStartedData = { format: 'singles', target_points: 11, win_by: 2, teams: { A: ['a1'], B: ['b1'] } }

function makeEvents(seq: string): MatchEvent[] {
  const payloads: EventPayload[] = [
    { type: 'MATCH_STARTED', data: SINGLES },
    ...[...seq].map((c) => ({ type: 'RALLY_WON', data: { team: c as TeamId } }) as EventPayload),
    { type: 'MATCH_FINISHED', data: {} },
  ]
  return payloads.map((p, i) => ({
    ...p,
    event_id: `e${i}`,
    match_id: 'm1',
    device_id: 'd1',
    user_id: 'u1',
    seq: i + 1,
    created_at: '2026-12-15T10:00:00Z',
    sync_status: 'synced',
  })) as MatchEvent[]
}

describe('M29 Match Replay & Momentum Timeline', () => {
  it('tracks lead changes, side-outs, game points, and biggest run accurately', () => {
    // A scores 2 (2-0), sideout to B, B scores 4 (2-4 -> lead change!), sideout to A, A scores 9 straight to win 11-4!
    const events = makeEvents('AA' + 'B' + 'BBBB' + 'A' + 'AAAAAAAAA')
    const out = buildMatchReplay(events)
    expect(out.hasPointByPoint).toBe(true)
    expect(out.leadChanges).toBeGreaterThanOrEqual(2) // A led -> B led -> A led
    expect(out.sideOuts).toBe(2)
    expect(out.gamePoints).toBeGreaterThanOrEqual(1)
    expect(out.biggestRun).not.toBeNull()
    expect(out.biggestRun!.team).toBe('A')
    expect(out.biggestRun!.points).toBe(9)
    expect(out.frames.at(-1)?.kind).toBe('final')
    expect(out.frames.at(-1)?.scoreA).toBe(11)
    expect(out.frames.at(-1)?.scoreB).toBe(4)
  })

  it('handles quick-entry final-score matches gracefully', () => {
    const events: MatchEvent[] = [
      {
        event_id: 'e1', match_id: 'm1', device_id: 'd1', user_id: 'u1', seq: 1,
        created_at: '2026-12-15T10:00:00Z', sync_status: 'synced',
        type: 'MATCH_STARTED', data: SINGLES,
      },
      {
        event_id: 'e2', match_id: 'm1', device_id: 'd1', user_id: 'u1', seq: 2,
        created_at: '2026-12-15T10:05:00Z', sync_status: 'synced',
        type: 'SCORE_CORRECTED', data: { score: { A: 11, B: 7 }, serving_team: 'A', server_number: 1, server_id: 'a1' },
      },
    ]
    const out = buildMatchReplay(events)
    expect(out.hasPointByPoint).toBe(false)
    expect(out.frames.length).toBe(2)
  })
})

describe('M29 Weekly Player Recap', () => {
  it('computes 7-day record, PickleRank delta, best partner, and closest rival', () => {
    const now = new Date('2026-12-16T12:00:00Z')
    const recap = buildWeeklyRecap({
      playerId: 'kean',
      now,
      matches: [
        { id: 'm1', finished_at: '2026-12-15T10:00:00Z', winner: 'A', teamA: ['kean', 'mariel'], teamB: ['jay', 'mark'], delta: 14 },
        { id: 'm2', finished_at: '2026-12-14T10:00:00Z', winner: 'B', teamA: ['kean', 'mariel'], teamB: ['jay', 'mark'], delta: -8 },
        { id: 'm3', finished_at: '2026-12-13T10:00:00Z', winner: 'A', teamA: ['kean', 'mariel'], teamB: ['jay', 'ava'], delta: 12 },
        // Older than 7 days -> ignored
        { id: 'm_old', finished_at: '2026-12-01T10:00:00Z', winner: 'B', teamA: ['kean'], teamB: ['mark'], delta: -20 },
      ],
    })
    expect(recap.matchesPlayed).toBe(3)
    expect(recap.wins).toBe(2)
    expect(recap.losses).toBe(1)
    expect(recap.winRate).toBe(67)
    expect(recap.ratingDelta).toBe(18)
    expect(recap.bestPartner?.playerId).toBe('mariel')
    expect(recap.bestPartner?.wins).toBe(2)
    expect(recap.closestRival?.playerId).toBe('jay')
    expect(recap.closestRival?.games).toBe(3)
  })

  it('returns an honest zero state when no matches were played in the last 7 days', () => {
    const recap = buildWeeklyRecap({ playerId: 'kean', matches: [], now: new Date('2026-12-16T12:00:00Z') })
    expect(recap.matchesPlayed).toBe(0)
    expect(recap.bestPartner).toBeNull()
    expect(recap.closestRival).toBeNull()
  })
})
