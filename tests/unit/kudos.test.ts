import { describe, expect, it } from 'vitest'
import {
  applyMatchKudos,
  eligibleKudosRecipients,
  KUDOS_TAGS,
  kudosGivenForMatch,
  MAX_KUDOS_PER_PLAYER,
  summarizePlayerKudos,
  type KudosRecord,
} from '../../src/domain/kudos'

describe('kudos domain (M18)', () => {
  it('contains all 21 on-court skill and community kudos tags', () => {
    expect(KUDOS_TAGS).toHaveLength(21)
    expect(KUDOS_TAGS.filter((t) => t.category === 'skill')).toHaveLength(11)
    expect(KUDOS_TAGS.filter((t) => t.category === 'community')).toHaveLength(10)
    expect(KUDOS_TAGS.some((t) => t.id === 'atp' && t.label === 'ATP')).toBe(true)
    expect(KUDOS_TAGS.some((t) => t.id === 'soft-game' && t.label === 'Soft Game')).toBe(true)
    expect(KUDOS_TAGS.some((t) => t.id === 'sportsmanship')).toBe(true)
    expect(KUDOS_TAGS.some((t) => t.id === 'hosting')).toBe(true)
  })

  it('excludes self from eligible recipients and deduplicates roster ids', () => {
    expect(eligibleKudosRecipients('me', ['me', 'mariel', 'mark', 'jay', 'mariel'])).toEqual(['mariel', 'mark', 'jay'])
  })

  it('records kudos per match, enforces max per player, forbids self-kudos, and replaces on edit', () => {
    let list: KudosRecord[] = []
    list = applyMatchKudos(list, {
      matchId: 'm1',
      fromId: 'me',
      toId: 'me',
      tags: ['atp'],
      createdAt: '2026-12-16T00:00:00Z',
    })
    expect(list).toHaveLength(0)

    list = applyMatchKudos(list, {
      matchId: 'm1',
      fromId: 'me',
      toId: 'mariel',
      tags: ['atp', 'soft-game', 'soft-game', 'heart', 'style'],
      createdAt: '2026-12-16T00:00:00Z',
    })
    expect(list).toHaveLength(MAX_KUDOS_PER_PLAYER)
    expect(kudosGivenForMatch(list, 'm1', 'me').mariel).toEqual(['atp', 'soft-game', 'heart'])

    list = applyMatchKudos(list, {
      matchId: 'm1',
      fromId: 'me',
      toId: 'mariel',
      tags: ['dinking'],
      createdAt: '2026-12-16T00:01:00Z',
    })
    expect(kudosGivenForMatch(list, 'm1', 'me').mariel).toEqual(['dinking'])
  })

  it('summarizes received kudos by tag count and category', () => {
    const records: KudosRecord[] = [
      { id: '1', matchId: 'm1', fromId: 'a', toId: 'mariel', tagId: 'soft-game', createdAt: '2026-12-15T10:00:00Z' },
      { id: '2', matchId: 'm2', fromId: 'b', toId: 'mariel', tagId: 'soft-game', createdAt: '2026-12-15T11:00:00Z' },
      { id: '3', matchId: 'm2', fromId: 'b', toId: 'mariel', tagId: 'sportsmanship', createdAt: '2026-12-15T11:00:00Z' },
      { id: '4', matchId: 'm2', fromId: 'a', toId: 'other', tagId: 'atp', createdAt: '2026-12-15T11:00:00Z' },
    ]
    const sum = summarizePlayerKudos(records, 'mariel')
    expect(sum.total).toBe(3)
    expect(sum.byCategory).toEqual({ skill: 2, community: 1 })
    expect(sum.byTag.map((x) => [x.tag.id, x.count])).toEqual([
      ['soft-game', 2],
      ['sportsmanship', 1],
    ])
  })
})
