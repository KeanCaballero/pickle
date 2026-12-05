/**
 * Changes to a shared Roulette session, as actions that can be replayed on the
 * latest state (M4). Each action is a no-op (null) once it no longer applies,
 * so two phones tapping the same button change the board once. Random draws
 * use the action's seed, so a phone's preview matches what gets saved.
 * Pure: no React, no IO.
 */
import {
  addPlayer,
  attachMatch,
  nextOnCourt,
  removePlayer,
  reshuffle,
  sessionPlayers,
  type RouletteOptions,
  type Session,
} from './roulette'

export type RouletteAction =
  | { type: 'attach'; court: number; matchId: string }
  | { type: 'next'; court: number; matchId: string; seed: number }
  | { type: 'reshuffle'; seed: number }
  | { type: 'add'; playerId: string; seed: number }
  | { type: 'remove'; playerId: string; seed: number }

export type BaseOptions = Omit<RouletteOptions, 'rng'>

/** mulberry32: small, fast, repeatable. */
export function seededRng(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const newSeed = () => Math.floor(Math.random() * 2 ** 31)

const playersOn = (s: Session, court: number) => {
  const t = s.courts[court]?.teams
  return t ? [...t.A, ...t.B] : []
}

/** The new state, or null when the action no longer applies. */
export function applyAction(s: Session, a: RouletteAction, base: BaseOptions): Session | null {
  const o = (seed: number): RouletteOptions => ({ ...base, rng: seededRng(seed) })
  switch (a.type) {
    case 'attach': {
      const c = s.courts[a.court]
      return c?.teams && !c.matchId ? attachMatch(s, a.court, a.matchId) : null
    }
    case 'next':
      return s.courts[a.court]?.matchId === a.matchId ? nextOnCourt(s, a.court, o(a.seed)) : null
    case 'reshuffle':
      return s.courts.some((c) => c.teams && !c.matchId) ? reshuffle(s, o(a.seed)) : null
    case 'add': {
      const here = sessionPlayers(s).includes(a.playerId)
      return here && !s.leaving.includes(a.playerId) ? null : addPlayer(s, a.playerId, o(a.seed))
    }
    case 'remove':
      return sessionPlayers(s).includes(a.playerId) ? removePlayer(s, a.playerId, o(a.seed)) : null
  }
}

export interface ActionContext {
  me: string
  organizerId: string
  session: Session
}

/** Who may do what (design: M4 table). The organizer may do everything. */
export function allowed(a: RouletteAction, { me, organizerId, session }: ActionContext): boolean {
  if (me === organizerId) return true
  switch (a.type) {
    case 'attach':
    case 'next':
      return playersOn(session, a.court).includes(me)
    case 'add':
    case 'remove':
      return a.playerId === me
    case 'reshuffle':
      return false
  }
}
