/**
 * Scheduled games (M10): who's in, who waits, when a game is over.
 * The in-list is worked out from the answers, never stored, so it can't drift.
 * The same rule lives in SQL (private.game_in). Pure: no React, no IO.
 */
export type Answer = 'going' | 'maybe' | 'no'

export interface Rsvp {
  playerId: string
  answer: Answer
  /** When the answer last became "going"; null otherwise. */
  goingSince: string | null
}

export interface Lineup {
  in: string[]
  waitlist: string[]
  maybe: string[]
  no: string[]
}

/** A game is over 6 hours after it starts. */
export const PAST_AFTER_MS = 6 * 60 * 60 * 1000

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** First `cap` "going" answers by goingSince (then id) are in; the rest wait. */
export function lineup(rsvps: readonly Rsvp[], cap: number | null): Lineup {
  const going = rsvps
    .filter((r) => r.answer === 'going')
    .sort((a, b) => {
      const t = Date.parse(a.goingSince ?? '') - Date.parse(b.goingSince ?? '')
      return t || byId(a.playerId, b.playerId)
    })
    .map((r) => r.playerId)
  const of = (a: Answer) => rsvps.filter((r) => r.answer === a).map((r) => r.playerId).sort(byId)
  const n = cap ?? going.length
  return { in: going.slice(0, n), waitlist: going.slice(n), maybe: of('maybe'), no: of('no') }
}

export function isPast(startsAt: string, now: Date = new Date()): boolean {
  return now.getTime() >= Date.parse(startsAt) + PAST_AFTER_MS
}

/** The same moment seven days later. */
export function nextWeek(startsAt: string): string {
  return new Date(Date.parse(startsAt) + 7 * 24 * 60 * 60 * 1000).toISOString()
}

export type MyStatus =
  | { kind: 'in' }
  | { kind: 'waitlist'; position: number }
  | { kind: 'maybe' }
  | { kind: 'no' }
  | { kind: 'none' }

export function myStatus(l: Lineup, me: string): MyStatus {
  if (l.in.includes(me)) return { kind: 'in' }
  const w = l.waitlist.indexOf(me)
  if (w >= 0) return { kind: 'waitlist', position: w + 1 }
  if (l.maybe.includes(me)) return { kind: 'maybe' }
  if (l.no.includes(me)) return { kind: 'no' }
  return { kind: 'none' }
}

/** The stored answer after `answer`: staying "going" keeps your place; coming back goes to the end. */
export function answerAfter(prev: Rsvp | undefined, playerId: string, answer: Answer, nowIso: string): Rsvp {
  if (answer !== 'going') return { playerId, answer, goingSince: null }
  const keep = prev?.answer === 'going' && prev.goingSince
  return { playerId, answer, goingSince: keep ? prev.goingSince : nowIso }
}
