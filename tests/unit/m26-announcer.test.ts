import { describe, expect, it } from 'vitest'
import {
  announcement,
  announceRouletteRound,
  announceTournamentChampion,
  announceTournamentMatch,
} from '../../src/domain/announcer'
import { replay } from '../../src/domain/scoring'
import type { EventPayload, MatchEvent, MatchStartedData, TeamId } from '../../src/domain/types'

const DOUBLES: MatchStartedData = { format: 'doubles', target_points: 11, win_by: 2, teams: { A: ['a1', 'a2'], B: ['b1', 'b2'] } }
const SINGLES: MatchStartedData = { format: 'singles', target_points: 11, win_by: 2, teams: { A: ['a1'], B: ['b1'] } }
const names: Record<string, string> = { a1: 'Kean', a2: 'Mariel', b1: 'Jay', b2: 'Mark' }
const nameOf = (id: string) => names[id] ?? 'Player'

function state(start: MatchStartedData, seq: string) {
  const evs: EventPayload[] = [
    { type: 'MATCH_STARTED', data: start },
    ...[...seq].map((c) => ({ type: 'RALLY_WON', data: { team: c as TeamId } }) as EventPayload),
  ]
  return replay(
    evs.map((p, i) => ({
      ...p,
      event_id: `e${i}`,
      match_id: 'm',
      device_id: 'd',
      user_id: 'u',
      seq: i + 1,
      created_at: '',
      sync_status: 'pending',
    })) as MatchEvent[],
  )
}

describe('M26 AAA Courtside Announcer', () => {
  it('keeps standard referee calls backwards-compatible when opts are omitted', () => {
    expect(announcement(state(DOUBLES, ''), state(DOUBLES, 'A'), 'rally', nameOf)).toBe('1, 0, 2.')
  })

  it('calls out Deuce in hype style', () => {
    // A scores 10, B wins side-out, then B scores 10 -> 10-10 deuce
    const before = 'AAAAAAAAAA' + 'B' + 'BBBBBBBBB'
    const after = before + 'B'
    const line = announcement(state(SINGLES, before), state(SINGLES, after), 'rally', nameOf, { style: 'hype' })
    expect(line).toMatch(/Deuce/i)
    expect(line).toMatch(/Win by two/i)
  })

  it('celebrates a Golden Pickle 11-0 shutout in hype style', () => {
    const line = announcement(
      state(DOUBLES, 'AAAAAAAAAA'),
      state(DOUBLES, 'AAAAAAAAAAA'),
      'rally',
      nameOf,
      { style: 'hype' },
    )
    expect(line).toMatch(/Golden Pickle/i)
    expect(line).toMatch(/Kean and Mariel/i)
    expect(line).toMatch(/11 to 0/)
  })

  it('calls out a 4+ point hot run in hype style', () => {
    const line = announcement(
      state(SINGLES, 'AAA'),
      state(SINGLES, 'AAAA'),
      'rally',
      nameOf,
      { style: 'hype', run: 4 },
    )
    expect(line).toMatch(/4 straight/i)
  })

  it('announces Roulette courts clearly across referee and hype styles', () => {
    const courts = [
      { court: 1, teamA: ['Kean', 'Mariel'], teamB: ['Jay', 'Mark'] },
      { court: 2, teamA: ['Ava'], teamB: ['Leo'] },
    ]
    const refLine = announceRouletteRound(courts, 'referee')
    expect(refLine).toContain('Court 1: Kean and Mariel versus Jay and Mark.')
    expect(refLine).toContain('Court 2: Ava versus Leo.')

    const hypeLine = announceRouletteRound(courts, 'hype')
    expect(hypeLine).toMatch(/Courts are live/i)
    expect(hypeLine).toContain('Court 1')
  })

  it('announces tournament matches and champions', () => {
    const matchLine = announceTournamentMatch('Grand Final', ['Kean', 'Mariel'], ['Jay', 'Mark'], 'hype', 1)
    expect(matchLine).toMatch(/Grand Final/i)
    expect(matchLine).toMatch(/Court 1/i)
    expect(matchLine).toContain('Kean and Mariel')

    const champLine = announceTournamentChampion(['Kean', 'Mariel'], 'Sunday Open', 'hype')
    expect(champLine).toMatch(/Sunday Open/i)
    expect(champLine).toContain('Kean and Mariel')
    expect(champLine).toMatch(/champions/i)
  })
})
