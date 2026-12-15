/**
 * In-app inbox (M16): personal, actionable items for the signed-in player
 * derived locally from existing synced data, with per-item read and dismissed
 * state. Pure: no React, no IO.
 */
import type { ActivityItem } from './activity'

export type InboxFilter = 'all' | 'unread'

export interface LiveInboxMatch {
  id: string
  startedAt: string
  groupId: string
  scorerId: string
  paused: boolean
}

export interface TournamentCallItem {
  tournamentId: string
  tournamentName: string
  groupId: string
  fixtureId: string
  court: number
  calledAt: string
}

export interface KudosInboxInput {
  matchId: string
  fromId: string
  tagLabel: string
  createdAt: string
}

export interface InboxInput {
  me: string
  activity: readonly ActivityItem[]
  liveMatches: readonly LiveInboxMatch[]
  tournamentCalls: readonly TournamentCallItem[]
  kudos?: readonly KudosInboxInput[]
}

export interface InboxState {
  readIds: ReadonlySet<string>
  dismissedIds: ReadonlySet<string>
}

interface Base {
  id: string
  at: string
  groupId: string | null
  actionable: boolean
  read: boolean
}

export type InboxItem = Base & (
  | { kind: 'live_match'; matchId: string; isScorer: boolean; paused: boolean }
  | { kind: 'tournament_call'; tournamentId: string; tournamentName: string; court: number }
  | { kind: 'game_invite'; gameId: string; hostId: string; startsAt: string; place: string }
  | { kind: 'game_cancelled'; gameId: string; startsAt: string; place: string }
  | { kind: 'badge_earned'; badgeId: string; title: string }
  | { kind: 'match_result'; matchId: string; winners: string[]; losers: string[]; score: [number, number] }
  | { kind: 'tournament_win'; tournamentId: string; name: string }
  | { kind: 'kudos_received'; matchId: string; fromId: string; tags: string[] }
)

export function buildInbox(input: InboxInput, state: InboxState): InboxItem[] {
  const raw: Omit<InboxItem, 'read'>[] = []

  for (const m of input.liveMatches) {
    raw.push({
      id: `live:${m.id}`,
      kind: 'live_match',
      at: m.startedAt,
      groupId: m.groupId,
      actionable: true,
      matchId: m.id,
      isScorer: m.scorerId === input.me,
      paused: m.paused,
    } as Omit<InboxItem, 'read'>)
  }

  for (const c of input.tournamentCalls) {
    raw.push({
      id: `call:${c.tournamentId}:${c.fixtureId}`,
      kind: 'tournament_call',
      at: c.calledAt,
      groupId: c.groupId,
      actionable: true,
      tournamentId: c.tournamentId,
      tournamentName: c.tournamentName,
      court: c.court,
    } as Omit<InboxItem, 'read'>)
  }

  for (const a of input.activity) {
    if (!a.forYou) continue
    switch (a.kind) {
      case 'game':
        raw.push({
          id: a.id,
          kind: 'game_invite',
          at: a.at,
          groupId: a.groupId,
          actionable: true,
          gameId: a.gameId,
          hostId: a.hostId,
          startsAt: a.startsAt,
          place: a.place,
        } as Omit<InboxItem, 'read'>)
        break
      case 'cancelled':
        raw.push({
          id: a.id,
          kind: 'game_cancelled',
          at: a.at,
          groupId: a.groupId,
          actionable: false,
          gameId: a.gameId,
          startsAt: a.startsAt,
          place: a.place,
        } as Omit<InboxItem, 'read'>)
        break
      case 'badge':
        raw.push({
          id: a.id,
          kind: 'badge_earned',
          at: a.at,
          groupId: null,
          actionable: false,
          badgeId: a.badgeId,
          title: a.title,
        } as Omit<InboxItem, 'read'>)
        break
      case 'result':
        raw.push({
          id: a.id,
          kind: 'match_result',
          at: a.at,
          groupId: a.groupId,
          actionable: false,
          matchId: a.matchId,
          winners: a.winners,
          losers: a.losers,
          score: a.score,
        } as Omit<InboxItem, 'read'>)
        break
      case 'champion':
        raw.push({
          id: a.id,
          kind: 'tournament_win',
          at: a.at,
          groupId: a.groupId,
          actionable: false,
          tournamentId: a.tournamentId,
          name: a.name,
        } as Omit<InboxItem, 'read'>)
        break
    }
  }

  // Group received kudos per (matchId, fromId) into one clean notification
  if (input.kudos?.length) {
    const grouped = new Map<string, { matchId: string; fromId: string; tags: string[]; at: string }>()
    for (const k of input.kudos) {
      const key = `${k.matchId}:${k.fromId}`
      const cur = grouped.get(key)
      if (!cur) {
        grouped.set(key, { matchId: k.matchId, fromId: k.fromId, tags: [k.tagLabel], at: k.createdAt })
      } else {
        if (!cur.tags.includes(k.tagLabel)) cur.tags.push(k.tagLabel)
        if (k.createdAt > cur.at) cur.at = k.createdAt
      }
    }
    for (const [key, g] of grouped) {
      raw.push({
        id: `kudos:${key}`,
        kind: 'kudos_received',
        at: g.at,
        groupId: null,
        actionable: false,
        matchId: g.matchId,
        fromId: g.fromId,
        tags: g.tags,
      } as Omit<InboxItem, 'read'>)
    }
  }

  return raw
    .filter((i) => !state.dismissedIds.has(i.id))
    .map((i) => ({ ...i, read: state.readIds.has(i.id) }) as InboxItem)
    .sort((a, b) => Number(b.actionable) - Number(a.actionable) || b.at.localeCompare(a.at) || a.id.localeCompare(b.id))
}

export const unreadCount = (items: readonly InboxItem[]): number => items.filter((i) => !i.read).length

export const filterInbox = (items: readonly InboxItem[], filter: InboxFilter): InboxItem[] =>
  filter === 'unread' ? items.filter((i) => !i.read) : [...items]
