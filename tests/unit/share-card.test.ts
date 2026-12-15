import { describe, expect, it } from 'vitest'
import {
  buildAchievementCard,
  buildBestDuoCard,
  buildHeadToHeadCard,
  buildMatchCard,
  buildPlayerProfileCard,
  buildSeasonChampionCard,
  renderShareCardSvg,
  SHARE_CARD_DIMENSIONS,
  shareCardFilename,
} from '../../src/domain/shareCard'

describe('shareCard domain (M15)', () => {
  it('builds a match result card only for completed matches', () => {
    expect(buildMatchCard({
      completed: false,
      format: 'doubles',
      finishedAt: null,
      winner: null,
      teamA: ['Kean', 'Ana'],
      teamB: ['Sam', 'Jay'],
      scoreA: 8,
      scoreB: 6,
    })).toBeNull()

    const card = buildMatchCard({
      completed: true,
      format: 'doubles',
      finishedAt: '2026-12-12T10:00:00.000Z',
      winner: 'A',
      teamA: ['Kean', 'Ana'],
      teamB: ['Sam', 'Jay'],
      scoreA: 11,
      scoreB: 7,
      groupName: 'Sunday Crew',
    })
    expect(card).toMatchObject({ kind: 'match', winner: 'A', scoreA: 11, scoreB: 7 })
  })

  it('builds head-to-head, season champion (5+ games), best duo (3+ games), and earned achievement cards', () => {
    expect(buildHeadToHeadCard({ playerA: 'Kean', playerB: 'Sam', winsA: 0, winsB: 0 })).toBeNull()
    const h2h = buildHeadToHeadCard({ playerA: 'Kean', playerB: 'Sam', winsA: 5, winsB: 4, label: 'Close rivalry' })
    expect(h2h).toMatchObject({ kind: 'head_to_head', total: 9, winRateA: 56, winRateB: 44, label: 'Close rivalry' })

    expect(buildSeasonChampionCard({ groupName: 'Crew', seasonName: 'Oct – Dec 2026', championName: 'Kean', rating: 1090, wins: 3, losses: 1 })).toBeNull()
    expect(buildSeasonChampionCard({ groupName: 'Crew', seasonName: 'Oct – Dec 2026', championName: 'Kean', rating: 1090, wins: 4, losses: 1 })).toMatchObject({ kind: 'season_champion', rank: 1 })

    expect(buildBestDuoCard({ playerA: 'Kean', playerB: 'Ana', wins: 2, losses: 0 })).toBeNull()
    expect(buildBestDuoCard({ playerA: 'Kean', playerB: 'Ana', wins: 3, losses: 1, groupName: 'Crew' })).toMatchObject({ kind: 'best_duo', games: 4, winRate: 75 })

    expect(buildAchievementCard({ playerName: 'Kean', title: 'Shutout', description: 'Win 11-0', earnedAt: null })).toBeNull()
    expect(buildAchievementCard({ playerName: 'Kean', title: 'Shutout', description: 'Win 11-0', earnedAt: '2026-12-10T10:00:00.000Z' })).toMatchObject({ kind: 'achievement', title: 'Shutout' })
  })

  it('renders valid SVG for portrait (1080x1350) and square (1080x1080) with XML escaping and long name safety', () => {
    const card = buildMatchCard({
      completed: true,
      format: 'singles',
      finishedAt: '2026-12-12T10:00:00.000Z',
      winner: 'B',
      teamA: ['A & B <Long Player Name Exceeding Normal Width>'],
      teamB: ['Sam'],
      scoreA: 9,
      scoreB: 11,
    })!
    const portrait = renderShareCardSvg(card, 'portrait')
    expect(portrait).toContain(`width="${SHARE_CARD_DIMENSIONS.portrait.width}"`)
    expect(portrait).toContain(`height="${SHARE_CARD_DIMENSIONS.portrait.height}"`)
    expect(portrait).toContain('PICKLE')
    expect(portrait).toContain('&amp;')
    expect(portrait).not.toContain('<Long')

    const square = renderShareCardSvg(card, 'square')
    expect(square).toContain('width="1080"')
    expect(square).toContain('height="1080"')
  })

  it('produces clean PNG filenames for every card type', () => {
    const card = buildSeasonChampionCard({ groupName: 'Sunday Crew!', seasonName: 'Oct – Dec 2026', championName: 'Kean', rating: 1100, wins: 6, losses: 1 })!
    expect(shareCardFilename(card, 'portrait')).toMatch(/^pickle-champion-sunday-crew-oct-dec-2026\.png$/)
  })

  it('renders subtle aura and VFX accents into portrait cards when provided', () => {
    const card = buildAchievementCard({
      playerName: 'Kean',
      title: 'Shutout',
      description: 'Win 11-0',
      earnedAt: '2026-12-10T10:00:00.000Z',
      auraTier: 'mythic',
      fxId: 'solar-embers',
    })!
    const svg = renderShareCardSvg(card, 'portrait')
    expect(svg).toContain('id="sc-aura-glow"')
    expect(svg).toContain('#facc15')
  })

  it('builds and renders a collectible Player Profile Share Card (M20A)', () => {
    expect(
      buildPlayerProfileCard({
        playerName: '   ',
        avatar: '👑',
        rating: 1112,
        rank: 1,
        wins: 12,
        losses: 2,
        level: 12,
        auraLabel: 'Mythic aura',
      }),
    ).toBeNull()

    const card = buildPlayerProfileCard({
      playerName: 'Kean',
      avatar: '👑',
      rating: 1148,
      rank: 1,
      wins: 14,
      losses: 2,
      level: 12,
      auraLabel: 'Mythic aura',
      titles: 2,
      topKudos: [
        { label: 'Soft Game', count: 5 },
        { label: 'Leadership', count: 3 },
      ],
      auraTier: 'mythic',
      fxId: 'solar-embers',
    })!
    expect(card).toMatchObject({ kind: 'player_profile', winRate: 88, titles: 2 })
    expect(shareCardFilename(card)).toBe('pickle-profile-kean.png')
    const svg = renderShareCardSvg(card, 'portrait')
    expect(svg).toContain('PLAYER CARD')
    expect(svg).toContain('1148')
    expect(svg).toContain('Soft Game ×5')
    expect(svg).toContain('#facc15')
  })
})
