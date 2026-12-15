import { describe, expect, it } from 'vitest'
import { buildInbox, filterInbox, unreadCount, type InboxInput, type InboxState } from '../../src/domain/inbox'

const emptyState: InboxState = { readIds: new Set(), dismissedIds: new Set() }

const baseInput: InboxInput = {
  me: 'p1',
  activity: [
    { id: 'game:g1', kind: 'game', at: '2026-12-15T09:00:00Z', groupId: 'grp1', forYou: true, gameId: 'g1', hostId: 'p2', startsAt: '2026-12-16T09:00:00Z', place: 'Court A' },
    { id: 'game:g2', kind: 'game', at: '2026-12-15T08:00:00Z', groupId: 'grp1', forYou: false, gameId: 'g2', hostId: 'p1', startsAt: '2026-12-16T10:00:00Z', place: 'Court B' },
    { id: 'result:m1', kind: 'result', at: '2026-12-15T07:00:00Z', groupId: 'grp1', forYou: true, matchId: 'm1', winners: ['p1'], losers: ['p2'], score: [11, 6] },
    { id: 'result:m2', kind: 'result', at: '2026-12-15T06:00:00Z', groupId: 'grp1', forYou: false, matchId: 'm2', winners: ['p2'], losers: ['p3'], score: [11, 8] },
    { id: 'badge:first-win', kind: 'badge', at: '2026-12-15T07:01:00Z', groupId: null, forYou: true, badgeId: 'first-win', title: 'First win' },
  ],
  liveMatches: [
    { id: 'm-live', startedAt: '2026-12-15T10:00:00Z', groupId: 'grp1', scorerId: 'p1', paused: false },
  ],
  tournamentCalls: [
    { tournamentId: 't1', tournamentName: 'Cup', groupId: 'grp1', fixtureId: 'b0-0', court: 1, calledAt: '2026-12-15T10:05:00Z' },
  ],
}

describe('inbox domain (M16)', () => {
  it('builds personal inbox items only, excluding non-personal group items', () => {
    const items = buildInbox(baseInput, emptyState)
    const ids = items.map((i) => i.id)
    expect(ids).toContain('live:m-live')
    expect(ids).toContain('call:t1:b0-0')
    expect(ids).toContain('game:g1')
    expect(ids).toContain('result:m1')
    expect(ids).toContain('badge:first-win')
    expect(ids).not.toContain('game:g2')
    expect(ids).not.toContain('result:m2')
  })

  it('tracks unreadCount, read state, dismissed state, and All/Unread filtering', () => {
    const state: InboxState = {
      readIds: new Set(['result:m1']),
      dismissedIds: new Set(['badge:first-win']),
    }
    const items = buildInbox(baseInput, state)
    expect(items.some((i) => i.id === 'badge:first-win')).toBe(false)
    expect(items.find((i) => i.id === 'result:m1')?.read).toBe(true)
    expect(unreadCount(items)).toBe(3)
    expect(filterInbox(items, 'unread').map((i) => i.id)).not.toContain('result:m1')
    expect(filterInbox(items, 'all')).toHaveLength(4)
  })

  it('handles empty input cleanly', () => {
    const items = buildInbox({ me: 'p1', activity: [], liveMatches: [], tournamentCalls: [] }, emptyState)
    expect(items).toEqual([])
    expect(unreadCount(items)).toBe(0)
  })

  it('groups received kudos per match and sender into one social inbox item (M20A)', () => {
    const items = buildInbox(
      {
        me: 'p1',
        activity: [],
        liveMatches: [],
        tournamentCalls: [],
        kudos: [
          { matchId: 'm1', fromId: 'p2', tagLabel: 'Soft Game', createdAt: '2026-12-15T11:00:00Z' },
          { matchId: 'm1', fromId: 'p2', tagLabel: 'Sportsmanship', createdAt: '2026-12-15T11:01:00Z' },
        ],
      },
      emptyState,
    )
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      id: 'kudos:m1:p2',
      kind: 'kudos_received',
      fromId: 'p2',
      tags: ['Soft Game', 'Sportsmanship'],
    })
  })
})
