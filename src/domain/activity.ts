/**
 * Activity feed (M12): what happened in your groups lately, built on the phone
 * from rows it already has. Pure; the app layer gathers the inputs.
 * Design: docs/superpowers/specs/2026-12-15-m12-activity-design.md
 */

export const WINDOW_DAYS = 30

type Side = 'A' | 'B'
type Answer = 'going' | 'maybe' | 'no'

export interface ActivityInput {
  matches: { id: string; groupId: string | null; finishedAt: string; winner: Side | null; scoreA: number; scoreB: number; teams: Record<Side, string[]> }[]
  games: { id: string; groupId: string; hostId: string; startsAt: string; place: string; status: 'upcoming' | 'cancelled'; createdAt: string; updatedAt: string; myAnswer: Answer | null }[]
  members: { groupId: string; playerId: string; joinedAt: string }[]
  tournaments: { id: string; groupId: string; name: string; status: string; updatedAt: string; champions: string[] }[]
  badges: { id: string; title: string; earnedAt: string }[]
}

interface Base { id: string; at: string; groupId: string | null; forYou: boolean }
export type ActivityItem = Base & (
  | { kind: 'result'; matchId: string; winners: string[]; losers: string[]; score: [number, number] }
  | { kind: 'game'; gameId: string; hostId: string; startsAt: string; place: string }
  | { kind: 'cancelled'; gameId: string; startsAt: string; place: string }
  | { kind: 'joined'; playerId: string }
  | { kind: 'champion'; tournamentId: string; name: string; champions: string[] }
  | { kind: 'badge'; badgeId: string; title: string }
)

export function buildActivity(input: ActivityInput, me: string, now: Date = new Date()): ActivityItem[] {
  const out: ActivityItem[] = []
  for (const m of input.matches) {
    if (!m.winner) continue
    const lose: Side = m.winner === 'A' ? 'B' : 'A'
    const winners = m.teams[m.winner], losers = m.teams[lose]
    const score: [number, number] = m.winner === 'A' ? [m.scoreA, m.scoreB] : [m.scoreB, m.scoreA]
    out.push({ id: `result:${m.id}`, kind: 'result', at: m.finishedAt, groupId: m.groupId, matchId: m.id, winners, losers, score,
      forYou: winners.includes(me) || losers.includes(me) })
  }
  for (const g of input.games) {
    const upcoming = g.status === 'upcoming' && Date.parse(g.startsAt) > now.getTime()
    out.push({ id: `game:${g.id}`, kind: 'game', at: g.createdAt, groupId: g.groupId, gameId: g.id, hostId: g.hostId, startsAt: g.startsAt, place: g.place,
      forYou: upcoming && g.hostId !== me && g.myAnswer === null })
    if (g.status === 'cancelled') {
      out.push({ id: `cancelled:${g.id}`, kind: 'cancelled', at: g.updatedAt, groupId: g.groupId, gameId: g.id, startsAt: g.startsAt, place: g.place,
        forYou: g.myAnswer === 'going' || g.myAnswer === 'maybe' })
    }
  }
  for (const m of input.members) {
    if (m.playerId === me) continue
    out.push({ id: `joined:${m.groupId}:${m.playerId}`, kind: 'joined', at: m.joinedAt, groupId: m.groupId, playerId: m.playerId, forYou: false })
  }
  for (const t of input.tournaments) {
    if (t.status !== 'done' || t.champions.length === 0) continue
    out.push({ id: `champion:${t.id}`, kind: 'champion', at: t.updatedAt, groupId: t.groupId, tournamentId: t.id, name: t.name, champions: t.champions,
      forYou: t.champions.includes(me) })
  }
  for (const b of input.badges) {
    out.push({ id: `badge:${b.id}`, kind: 'badge', at: b.earnedAt, groupId: null, badgeId: b.id, title: b.title, forYou: true })
  }
  const since = now.getTime() - WINDOW_DAYS * 86_400_000
  return out
    .filter((i) => Date.parse(i.at) >= since)
    .sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
}
