import { describe, expect, it } from 'vitest'
import { announcement } from '../../src/domain/announcer'
import { replay } from '../../src/domain/scoring'
import type { EventPayload, MatchEvent, MatchStartedData, TeamId } from '../../src/domain/types'

const DOUBLES: MatchStartedData = { format: 'doubles', target_points: 11, win_by: 2, teams: { A: ['kean', 'alex'], B: ['mark', 'jay'] } }
const SINGLES: MatchStartedData = { format: 'singles', target_points: 11, win_by: 2, teams: { A: ['kean'], B: ['mark'] } }
const names: Record<string, string> = { kean: 'Kean', alex: 'Alex', mark: 'Mark', jay: 'Jay' }
const nameOf = (id: string) => names[id] ?? '?'

function state(start: MatchStartedData, s: string) {
  const evs = [{ type: 'MATCH_STARTED', data: start } as EventPayload, ...[...s].map((c) => ({ type: 'RALLY_WON', data: { team: c as TeamId } }) as EventPayload)]
  return replay(evs.map((p, i) => ({ ...p, event_id: `e${i}`, match_id: 'm', device_id: 'd', user_id: 'u', seq: i + 1, created_at: '', sync_status: 'pending' })) as MatchEvent[])
}
/** What is said going from `before` rallies to `after` rallies. */
const said = (start: MatchStartedData, before: string, after: string, kind: 'rally' | 'fix' = 'rally') =>
  announcement(state(start, before), state(start, after), kind, nameOf)

describe('score announcer', () => {
  it('calls the doubles score as three numbers', () => {
    expect(said(DOUBLES, 'AAA', 'AAAA')).toBe('4, 0, 2.')
  })

  it('calls the singles score as two numbers', () => {
    expect(said(SINGLES, 'A', 'AA')).toBe('2, 0.')
  })

  it('says Side out when the serve passes to the other team', () => {
    expect(said(DOUBLES, 'AAA', 'AAAB')).toBe('Side out. 0, 3, 1.')
  })

  it('a first-server fault in doubles is just the new call', () => {
    // B serves as #1 after the side-out; B faults → B's server #2
    expect(said(DOUBLES, 'AAAB', 'AAABA')).toBe('0, 3, 2.')
  })

  it('adds Game point when the next point wins', () => {
    expect(said(DOUBLES, 'AAAAAAAAA', 'AAAAAAAAAA')).toBe('10, 0, 2. Game point.')
  })

  it('announces the winners by name and the final score', () => {
    expect(said(DOUBLES, 'AAAAAAAAAA', 'AAAAAAAAAAA')).toBe('Game. Kean and Alex win, 11 to 0.')
    expect(said(SINGLES, 'AAAAAAAAAA', 'AAAAAAAAAAA')).toBe('Game. Kean wins, 11 to 0.')
  })

  it('says Correction after an undo or a corrected score', () => {
    expect(said(DOUBLES, 'AAAB', 'AAA', 'fix')).toBe('Correction. 3, 0, 2.')
  })

  it('says nothing when nothing changed', () => {
    expect(said(DOUBLES, 'AA', 'AA')).toBeNull()
  })
})
