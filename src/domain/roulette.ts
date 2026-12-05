/**
 * Pickle Roulette: who plays on which court, as a rolling court queue.
 *
 * - Courts fill from the front of the waiting line; when a court's match ends
 *   its players go to the back. People who waited always play next, so nobody
 *   sits out twice in a row when there are enough players to avoid it.
 * - Random: a uniform Fisher–Yates shuffle. Balanced: players are grouped by
 *   rating across courts, and each court is split to minimize the team-rating
 *   gap, avoiding recent partners where that costs little fairness.
 * - Invariant: every present player is on exactly one court or in the line
 *   (players who left mid-game finish it, then drop out).
 * Pure: no React, no IO. The RNG is passed in so tests are repeatable.
 */
import type { MatchFormat, Teams } from './types'

export type RouletteMode = 'random' | 'balanced'
export type Rng = () => number

export interface RouletteOptions {
  rating: (playerId: string) => number
  /** Pairs that partnered recently, as `pairKey(a, b)`. */
  recentPartners: ReadonlySet<string>
  rng: Rng
}

export interface Court {
  /** null = not enough people to fill it yet. */
  teams: Teams | null
  /** Set once the organizer taps Start. */
  matchId: string | null
}

export interface Session {
  format: MatchFormat
  mode: RouletteMode
  courts: Court[]
  /** Waiting line, front first. */
  queue: string[]
  /** Players who left while on a started court: they finish, then drop out. */
  leaving: string[]
  /** True once any court has started (reshuffle then only re-teams). */
  started: boolean
}

/** Doubles teams use 2 per side, so 4 per court; singles 2 per court. */
export const courtSize = (f: MatchFormat) => (f === 'doubles' ? 4 : 2)
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)
const playersOf = (t: Teams | null) => (t ? [...t.A, ...t.B] : [])

export function shuffle<T>(xs: readonly T[], rng: Rng): T[] {
  const out = [...xs]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** Recent partnerships cost this many rating points of imbalance. */
const REPEAT_PENALTY = 40

/** Split 2 (singles) or 4 (doubles) players into two teams. */
export function makeTeams(players: readonly string[], format: MatchFormat, mode: RouletteMode, o: RouletteOptions): Teams {
  const p = shuffle(players, o.rng) // random order also breaks ties fairly in balanced mode
  if (format === 'singles') return { A: [p[0]!], B: [p[1]!] }
  if (mode === 'random') return { A: [p[0]!, p[1]!], B: [p[2]!, p[3]!] }
  const avg = (ids: string[]) => ids.reduce((s, id) => s + o.rating(id), 0) / ids.length
  const splits: Teams[] = [
    { A: [p[0]!, p[1]!], B: [p[2]!, p[3]!] },
    { A: [p[0]!, p[2]!], B: [p[1]!, p[3]!] },
    { A: [p[0]!, p[3]!], B: [p[1]!, p[2]!] },
  ]
  const cost = (t: Teams) =>
    Math.abs(avg(t.A) - avg(t.B)) +
    REPEAT_PENALTY * [t.A, t.B].filter(([a, b]) => o.recentPartners.has(pairKey(a!, b!))).length
  return splits.reduce((best, t) => (cost(t) < cost(best) ? t : best))
}

/** Fill every empty court from the front of the line while enough people wait. */
function fillCourts(s: Session, o: RouletteOptions): Session {
  const size = courtSize(s.format)
  const queue = [...s.queue]
  const courts = s.courts.map((c) => {
    if (c.teams || queue.length < size) return c
    return { teams: makeTeams(queue.splice(0, size), s.format, s.mode, o), matchId: null }
  })
  return { ...s, courts, queue }
}

export function startSession(present: readonly string[], courtCount: number, format: MatchFormat, mode: RouletteMode, o: RouletteOptions): Session {
  const size = courtSize(format)
  const drawn = shuffle(present, o.rng) // who plays first is random in both modes
  const playing = drawn.slice(0, Math.min(courtCount, Math.floor(drawn.length / size)) * size)
  const waiting = drawn.slice(playing.length)
  // Balanced: strongest players together, so each court is an even game.
  const ordered = mode === 'balanced' ? [...playing].sort((a, b) => o.rating(b) - o.rating(a)) : playing
  const empty: Session = {
    format,
    mode,
    courts: Array.from({ length: courtCount }, () => ({ teams: null, matchId: null })),
    queue: ordered,
    leaving: [],
    started: false,
  }
  const filled = fillCourts(empty, o)
  return { ...filled, queue: [...filled.queue, ...waiting] }
}

export function attachMatch(s: Session, court: number, matchId: string): Session {
  return { ...s, started: true, courts: s.courts.map((c, i) => (i === court ? { ...c, matchId } : c)) }
}

/** The court's match is over: its players go to the back of the line, the front fills the court. */
export function nextOnCourt(s: Session, court: number, o: RouletteOptions): Session {
  const done = playersOf(s.courts[court]!.teams)
  const back = shuffle(done.filter((id) => !s.leaving.includes(id)), o.rng)
  const cleared: Session = {
    ...s,
    courts: s.courts.map((c, i) => (i === court ? { teams: null, matchId: null } : c)),
    queue: [...s.queue, ...back],
    leaving: s.leaving.filter((id) => !done.includes(id)),
  }
  return fillCourts(cleared, o)
}

/** New draw. Before any start: everyone. After: new teams on unstarted courts only. */
export function reshuffle(s: Session, o: RouletteOptions): Session {
  if (!s.started) {
    const present = [...s.courts.flatMap((c) => playersOf(c.teams)), ...s.queue]
    return startSession(present, s.courts.length, s.format, s.mode, o)
  }
  return {
    ...s,
    courts: s.courts.map((c) => (c.teams && !c.matchId ? { teams: makeTeams(playersOf(c.teams), s.format, s.mode, o), matchId: null } : c)),
  }
}

export function addPlayer(s: Session, id: string, o: RouletteOptions): Session {
  const here = s.queue.includes(id) || s.courts.some((c) => playersOf(c.teams).includes(id))
  if (here) return { ...s, leaving: s.leaving.filter((x) => x !== id) }
  return fillCourts({ ...s, queue: [...s.queue, id] }, o)
}

export function removePlayer(s: Session, id: string, o: RouletteOptions): Session {
  const court = s.courts.findIndex((c) => playersOf(c.teams).includes(id))
  if (court === -1) return { ...s, queue: s.queue.filter((x) => x !== id) }
  const c = s.courts[court]!
  if (c.matchId) return { ...s, leaving: [...new Set([...s.leaving, id])] }
  // Unstarted court: the others go back to the front of the line, then refill.
  const rest = playersOf(c.teams).filter((x) => x !== id)
  const cleared: Session = {
    ...s,
    courts: s.courts.map((x, i) => (i === court ? { teams: null, matchId: null } : x)),
    queue: [...rest, ...s.queue],
  }
  return fillCourts(cleared, o)
}

/** Everyone in the session right now (on a court or waiting). */
export const sessionPlayers = (s: Session) => [...s.courts.flatMap((c) => playersOf(c.teams)), ...s.queue]
