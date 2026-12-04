import { describe, expect, it } from 'vitest'
import { accepts, replay } from '../../src/domain/scoring'
import type { EventPayload, MatchEvent, MatchStartedData, TeamId } from '../../src/domain/types'

// --- helpers -------------------------------------------------------------
const DOUBLES: MatchStartedData = {
  format: 'doubles',
  target_points: 11,
  win_by: 2,
  teams: { A: ['kean', 'alex'], B: ['mark', 'jay'] },
}
const SINGLES: MatchStartedData = {
  format: 'singles',
  target_points: 11,
  win_by: 2,
  teams: { A: ['kean'], B: ['mark'] },
}

function build(start: MatchStartedData, ...rest: EventPayload[]): MatchEvent[] {
  return [{ type: 'MATCH_STARTED', data: start } as EventPayload, ...rest].map((p, i) => ({
    ...p,
    event_id: `e${i}`,
    match_id: 'm1',
    device_id: 'd1',
    user_id: 'u1',
    seq: i + 1,
    created_at: new Date(2026, 0, 1, 0, 0, i).toISOString(),
    sync_status: 'pending',
  })) as MatchEvent[]
}
const rally = (team: TeamId): EventPayload => ({ type: 'RALLY_WON', data: { team } })
const rallies = (s: string): EventPayload[] => [...s].map((c) => rally(c as TeamId))
const undo: EventPayload = { type: 'UNDO', data: {} }
const pause: EventPayload = { type: 'MATCH_PAUSED', data: {} }
const resume: EventPayload = { type: 'MATCH_RESUMED', data: {} }
const finish: EventPayload = { type: 'MATCH_FINISHED', data: {} }

// --- doubles -------------------------------------------------------------
describe('doubles side-out scoring', () => {
  it('starts at 0-0-2 with Team A right-court player serving', () => {
    const s = replay(build(DOUBLES))
    expect(s.score).toEqual({ A: 0, B: 0 })
    expect(s.servingTeam).toBe('A')
    expect(s.serverNumber).toBe(2)
    expect(s.serverId).toBe('kean')
    expect(s.scoreCall).toBe('0-0-2')
    expect(s.status).toBe('active')
  })

  it('serving team scores and keeps the same server', () => {
    const s = replay(build(DOUBLES, ...rallies('AA')))
    expect(s.score).toEqual({ A: 2, B: 0 })
    expect(s.serverId).toBe('kean')
    expect(s.scoreCall).toBe('2-0-2')
  })

  it('first lost rally at 0-0-2 is an immediate side-out to B server 1 (right court)', () => {
    const s = replay(build(DOUBLES, rally('B')))
    expect(s.score).toEqual({ A: 0, B: 0 })
    expect(s.servingTeam).toBe('B')
    expect(s.serverNumber).toBe(1)
    expect(s.serverId).toBe('mark')
    expect(s.scoreCall).toBe('0-0-1')
  })

  it('receiving team winning a rally never scores', () => {
    const s = replay(build(DOUBLES, ...rallies('AB')))
    expect(s.score).toEqual({ A: 1, B: 0 })
  })

  it('server 1 fault passes serve to partner as server 2', () => {
    // side-out to B (mark serves #1), then B faults -> jay serves #2
    const s = replay(build(DOUBLES, ...rallies('BA')))
    expect(s.servingTeam).toBe('B')
    expect(s.serverNumber).toBe(2)
    expect(s.serverId).toBe('jay')
    expect(s.scoreCall).toBe('0-0-2')
  })

  it('server 1 after side-out is the right-court player: partner when team score is odd', () => {
    // B side-out, B scores 1 (mark), B faults twice -> side-out to A at A=0
    // A scores 1 point (kean), A server2 faults -> side-out to B with B=1 (odd)
    // B's right-court player at odd score is jay
    const s = replay(build(DOUBLES, ...rallies('BBAA'), ...rallies('AB'), rally('B')))
    expect(s.score).toEqual({ A: 1, B: 1 })
    expect(s.servingTeam).toBe('B')
    expect(s.serverNumber).toBe(1)
    expect(s.serverId).toBe('jay')
  })

  it('server 1 after side-out is the starting-right player when team score is even', () => {
    // A serves 0-0-2, loses -> B #1 mark, B loses -> B #2 jay, B loses -> A #1, A=0 even -> kean
    const s = replay(build(DOUBLES, ...rallies('BAA')))
    expect(s.servingTeam).toBe('A')
    expect(s.serverNumber).toBe(1)
    expect(s.serverId).toBe('kean')
  })
})

// --- singles -------------------------------------------------------------
describe('singles scoring', () => {
  it('starts with Team A serving, two-number call', () => {
    const s = replay(build(SINGLES))
    expect(s.serverId).toBe('kean')
    expect(s.scoreCall).toBe('0-0')
  })

  it('side-out on every lost rally', () => {
    const s = replay(build(SINGLES, ...rallies('AB')))
    expect(s.score).toEqual({ A: 1, B: 0 })
    expect(s.servingTeam).toBe('B')
    expect(s.serverId).toBe('mark')
    expect(s.scoreCall).toBe('0-1')
  })
})

// --- winning -------------------------------------------------------------
describe('game end', () => {
  it('A wins 11-0', () => {
    const s = replay(build(DOUBLES, ...rallies('A'.repeat(11))))
    expect(s.score.A).toBe(11)
    expect(s.winner).toBe('A')
  })

  it('reports game point for the serving team', () => {
    const s = replay(build(DOUBLES, ...rallies('A'.repeat(10))))
    expect(s.gamePoint).toBe('A')
    expect(s.winner).toBeNull()
  })

  it('must win by 2', () => {
    // singles to reach 10-10 easily: A serves 10 points, side-out, B serves 10
    const ev = [...rallies('A'.repeat(10)), rally('B'), ...rallies('B'.repeat(10))]
    let s = replay(build(SINGLES, ...ev))
    expect(s.score).toEqual({ A: 10, B: 10 })
    s = replay(build(SINGLES, ...ev, rally('B')))
    expect(s.score.B).toBe(11)
    expect(s.winner).toBeNull()
    s = replay(build(SINGLES, ...ev, ...rallies('BB')))
    expect(s.winner).toBe('B')
  })

  it('supports a custom target', () => {
    const s = replay(build({ ...SINGLES, target_points: 5 }, ...rallies('AAAAA')))
    expect(s.winner).toBe('A')
  })

  it('ignores rallies after the game is decided', () => {
    const s = replay(build(SINGLES, ...rallies('A'.repeat(11)), rally('A')))
    expect(s.score.A).toBe(11)
  })

  it('MATCH_FINISHED completes a decided game', () => {
    const s = replay(build(SINGLES, ...rallies('A'.repeat(11)), finish))
    expect(s.status).toBe('completed')
    expect(s.winner).toBe('A')
  })

  it('MATCH_FINISHED is ignored while the game is undecided', () => {
    const s = replay(build(SINGLES, ...rallies('AAA'), finish))
    expect(s.status).toBe('active')
  })
})

// --- pause / undo / correction / notes ----------------------------------
describe('pause and resume', () => {
  it('pausing blocks rallies until resumed', () => {
    let s = replay(build(SINGLES, pause, rally('A')))
    expect(s.status).toBe('paused')
    expect(s.score.A).toBe(0)
    s = replay(build(SINGLES, pause, resume, rally('A')))
    expect(s.status).toBe('active')
    expect(s.score.A).toBe(1)
  })
})

describe('undo', () => {
  it('undoes the last rally including serve state', () => {
    const s = replay(build(DOUBLES, ...rallies('AB'), undo))
    expect(s.score).toEqual({ A: 1, B: 0 })
    expect(s.servingTeam).toBe('A')
    expect(s.serverNumber).toBe(2)
    expect(s.serverId).toBe('kean')
  })

  it('repeated undos keep popping', () => {
    const s = replay(build(DOUBLES, ...rallies('AAA'), undo, undo))
    expect(s.score.A).toBe(1)
  })

  it('undo with nothing to undo is a no-op', () => {
    const s = replay(build(DOUBLES, undo))
    expect(s.scoreCall).toBe('0-0-2')
  })

  it('undo reopens a decided (not finished) game', () => {
    const s = replay(build(SINGLES, ...rallies('A'.repeat(11)), undo))
    expect(s.winner).toBeNull()
    expect(s.score.A).toBe(10)
  })

  it('undo after MATCH_FINISHED is ignored', () => {
    const s = replay(build(SINGLES, ...rallies('A'.repeat(11)), finish, undo))
    expect(s.status).toBe('completed')
    expect(s.score.A).toBe(11)
  })

  it('undo reverts a score correction', () => {
    const fix: EventPayload = {
      type: 'SCORE_CORRECTED',
      data: { score: { A: 7, B: 3 }, serving_team: 'B', server_number: 1, server_id: 'jay' },
    }
    const s = replay(build(DOUBLES, ...rallies('AA'), fix, undo))
    expect(s.score).toEqual({ A: 2, B: 0 })
    expect(s.serverId).toBe('kean')
  })
})

describe('score correction', () => {
  it('sets full score and serve state', () => {
    const fix: EventPayload = {
      type: 'SCORE_CORRECTED',
      data: { score: { A: 7, B: 3 }, serving_team: 'B', server_number: 1, server_id: 'jay' },
    }
    const s = replay(build(DOUBLES, ...rallies('AA'), fix))
    expect(s.score).toEqual({ A: 7, B: 3 })
    expect(s.scoreCall).toBe('3-7-1')
    expect(s.serverId).toBe('jay')
  })

  it('a correction can decide the game', () => {
    const fix: EventPayload = {
      type: 'SCORE_CORRECTED',
      data: { score: { A: 11, B: 4 }, serving_team: 'A', server_number: 1, server_id: 'kean' },
    }
    expect(replay(build(DOUBLES, fix)).winner).toBe('A')
  })
})

describe('notes and ordering', () => {
  it('collects notes', () => {
    const s = replay(build(DOUBLES, { type: 'NOTE_ADDED', data: { text: 'windy' } }))
    expect(s.notes).toEqual(['windy'])
  })

  it('replays in seq order regardless of array order', () => {
    const ev = build(DOUBLES, ...rallies('AA'), undo)
    const s = replay([...ev].reverse())
    expect(s.score.A).toBe(1)
  })

  it('throws when there is no MATCH_STARTED', () => {
    expect(() => replay([])).toThrow()
  })
})

// --- G-004: correction validation ---------------------------------------
describe('score correction validation', () => {
  const bad = (data: Partial<{ score: { A: number; B: number }; serving_team: TeamId; server_number: 1 | 2; server_id: string }>): EventPayload => ({
    type: 'SCORE_CORRECTED',
    data: { score: { A: 3, B: 2 }, serving_team: 'A', server_number: 1, server_id: 'kean', ...data },
  })
  it('ignores negative scores', () => {
    expect(replay(build(DOUBLES, rally('A'), bad({ score: { A: -1, B: 2 } }))).score).toEqual({ A: 1, B: 0 })
  })
  it('ignores a server who is not on the serving team', () => {
    expect(replay(build(DOUBLES, rally('A'), bad({ server_id: 'mark' }))).score).toEqual({ A: 1, B: 0 })
  })
  it('ignores non-integer scores', () => {
    expect(replay(build(DOUBLES, bad({ score: { A: 2.5, B: 1 } }))).score).toEqual({ A: 0, B: 0 })
  })
})

// --- G-003: accepts() mirrors what replay would apply --------------------
describe('accepts', () => {
  const st = (...ev: EventPayload[]) => replay(build(SINGLES, ...ev))
  it('rejects rallies while paused or after the game is decided', () => {
    expect(accepts(st(pause), rally('A'))).toBe(false)
    expect(accepts(st(...rallies('A'.repeat(11))), rally('A'))).toBe(false)
    expect(accepts(st(), rally('A'))).toBe(true)
  })
  it('rejects finish before the game is decided', () => {
    expect(accepts(st(rally('A')), finish)).toBe(false)
    expect(accepts(st(...rallies('A'.repeat(11))), finish)).toBe(true)
  })
  it('rejects undo with nothing to undo', () => {
    expect(accepts(st(), undo)).toBe(false)
    expect(accepts(st(rally('A')), undo)).toBe(true)
  })
  it('rejects resume unless paused, and pause unless active and undecided', () => {
    expect(accepts(st(), resume)).toBe(false)
    expect(accepts(st(pause), resume)).toBe(true)
    expect(accepts(st(pause), pause)).toBe(false)
    expect(accepts(st(...rallies('A'.repeat(11))), pause)).toBe(false)
  })
  it('rejects everything once the match is finished', () => {
    const done = st(...rallies('A'.repeat(11)), finish)
    for (const p of [rally('A'), undo, pause, finish, { type: 'NOTE_ADDED', data: { text: 'gg' } } as EventPayload]) {
      expect(accepts(done, p)).toBe(false)
    }
  })
  it('rejects invalid corrections and blank notes', () => {
    const fix: EventPayload = { type: 'SCORE_CORRECTED', data: { score: { A: 1, B: 0 }, serving_team: 'A', server_number: 1, server_id: 'mark' } }
    expect(accepts(st(), fix)).toBe(false)
    expect(accepts(st(), { type: 'NOTE_ADDED', data: { text: '  ' } })).toBe(false)
  })
  it('a rejected event never changes the replayed state', () => {
    const prefixes: EventPayload[][] = [[], [pause], [rally('A')], rallies('A'.repeat(11)), [...rallies('A'.repeat(11)), finish]]
    const blankNote: EventPayload = { type: 'NOTE_ADDED', data: { text: '  ' } }
    const payloads: EventPayload[] = [rally('A'), rally('B'), undo, pause, resume, finish, blankNote]
    let rejected = 0
    for (const prefix of prefixes) {
      const before = replay(build(SINGLES, ...prefix))
      for (const p of payloads) {
        if (accepts(before, p)) continue
        rejected++
        expect(replay(build(SINGLES, ...prefix, p))).toEqual(before)
      }
    }
    expect(rejected).toBeGreaterThan(10)
  })
})
