import { describe, expect, it } from 'vitest'
import { achievements, BADGES, profileAura, type AchievementMatch } from '../../src/domain/achievements'

const ME = 'me'
let n = 0
/** A finished game for ME on side A. `day` orders games; `partner` makes it doubles. */
function game(day: number, won: boolean, o: { a?: number; b?: number; partner?: string; vs?: string[] } = {}): AchievementMatch {
  n++
  const a = o.a ?? (won ? 11 : 5)
  const b = o.b ?? (won ? 5 : 11)
  return {
    id: `g${String(n).padStart(4, '0')}`,
    finished_at: new Date(Date.UTC(2026, 0, 1) + day * 86_400_000).toISOString(),
    winner: won ? 'A' : 'B',
    score_a: a,
    score_b: b,
    teams: { A: o.partner ? [ME, o.partner] : [ME], B: o.vs ?? (o.partner ? ['x1', 'x2'] : ['x1']) },
  }
}
const get = (ms: AchievementMatch[], id: string) => achievements(ms, ME).find((b) => b.id === id)!
const dayOf = (iso: string | null) => (iso ? Math.round((Date.parse(iso) - Date.UTC(2026, 0, 1)) / 86_400_000) : null)

describe('achievements', () => {
  it('returns every badge, in BADGES order, locked with no games', () => {
    const all = achievements([], ME)
    expect(all.map((b) => b.id)).toEqual(BADGES.map((b) => b.id))
    expect(all).toHaveLength(18)
    for (const b of all) expect(b).toMatchObject({ progress: 0, earnedAt: null })
  })

  it('first win and game counts are earned on the game that reached the goal, even when games arrive out of order', () => {
    const ms = [game(1, false), game(2, false), game(3, true), ...Array.from({ length: 7 }, (_, i) => game(4 + i, false))]
    const shuffled = [...ms].reverse()
    expect(dayOf(get(shuffled, 'first-win').earnedAt)).toBe(3)
    expect(get(shuffled, 'games-10')).toMatchObject({ progress: 10, goal: 10 })
    expect(dayOf(get(shuffled, 'games-10').earnedAt)).toBe(10)
    expect(get(shuffled, 'games-50')).toMatchObject({ progress: 10, earnedAt: null })
  })

  it('progress stops at the goal', () => {
    const ms = Array.from({ length: 12 }, (_, i) => game(i, true))
    expect(get(ms, 'wins-10')).toMatchObject({ progress: 10, goal: 10 })
    expect(get(ms, 'first-win').progress).toBe(1)
  })

  it('5 in a row needs 5 straight wins; a loss resets the run', () => {
    const broken = [game(1, true), game(2, true), game(3, true), game(4, true), game(5, false), game(6, true)]
    expect(get(broken, 'streak-5')).toMatchObject({ progress: 4, earnedAt: null })
    const made = [...broken, game(7, true), game(8, true), game(9, true), game(10, true)]
    expect(dayOf(get(made, 'streak-5').earnedAt)).toBe(10)
  })

  it('a shutout is a win where the other side scored 0; a nail-biter is a win by exactly 2', () => {
    const ms = [game(1, true, { a: 11, b: 0 }), game(2, true, { a: 12, b: 10 }), game(3, false, { a: 9, b: 11 })]
    expect(dayOf(get(ms, 'shutout').earnedAt)).toBe(1)
    expect(dayOf(get(ms, 'nail-biter').earnedAt)).toBe(2)
    expect(get([game(1, false, { a: 0, b: 11 })], 'shutout').earnedAt).toBeNull()
  })

  it('perfect partner: 5 doubles wins with the same partner (singles and other partners do not count)', () => {
    const ms = [
      ...Array.from({ length: 4 }, (_, i) => game(i, true, { partner: 'p1' })),
      game(5, true, { partner: 'p2' }),
      game(6, true),
      game(7, false, { partner: 'p1' }),
    ]
    expect(get(ms, 'partner-5')).toMatchObject({ progress: 4, earnedAt: null })
    expect(dayOf(get([...ms, game(8, true, { partner: 'p1' })], 'partner-5').earnedAt)).toBe(8)
  })

  it('mixer counts different doubles partners, won or lost', () => {
    const ms = Array.from({ length: 10 }, (_, i) => game(i, i % 2 === 0, { partner: `p${i % 9}` }))
    expect(get(ms, 'mixer').progress).toBe(9)
    expect(dayOf(get([...ms, game(20, false, { partner: 'p99' })], 'mixer').earnedAt)).toBe(20)
  })

  it('ignores unfinished matches and games without the player', () => {
    const live = { ...game(1, true), winner: null }
    const other = { ...game(2, true), teams: { A: ['a', 'b'], B: ['c', 'd'] } }
    expect(get([live, other], 'games-10').progress).toBe(0)
  })

  it('derives profile aura tier, XP, and level from the highest earned badge rarity', () => {
    expect(profileAura(achievements([], 'me'))).toEqual({ tier: 'none', label: null, badgeTitle: null, xp: 0, level: 1 })
    expect(profileAura(achievements([game(1, true, { a: 11, b: 5 })], 'me'))).toMatchObject({ tier: 'common', label: 'Starter aura', badgeTitle: 'First win', xp: 100 })
    expect(profileAura(achievements([game(1, true, { a: 11, b: 9 })], 'me'))).toMatchObject({ tier: 'rare', label: 'Rare aura', badgeTitle: 'Nail-biter', xp: 500 })
    expect(profileAura(achievements([game(1, true, { a: 11, b: 0 })], 'me'))).toMatchObject({ tier: 'mythic', label: 'Mythic aura', badgeTitle: 'Shutout', xp: 2600 })
  })

  it('tracks M25 prestige achievements (Deuce Ice, Dominator, Lone Wolf, Unstoppable, Golden Pickle, Dynamic Duo, Centurion)', () => {
    // 3 overtime wins (>= 12 and both >= 10) earn Deuce Ice
    const deuceGames = [
      game(1, true, { a: 12, b: 10 }),
      game(2, true, { a: 14, b: 12 }),
      game(3, true, { a: 11, b: 9 }), // not overtime
      game(4, true, { a: 13, b: 11 }),
    ]
    expect(get(deuceGames, 'deuce-master')).toMatchObject({ progress: 3, goal: 3 })
    expect(dayOf(get(deuceGames, 'deuce-master').earnedAt)).toBe(4)

    // 5 wins by 6+ points earn Dominator
    const blowouts = Array.from({ length: 5 }, (_, i) => game(i + 1, true, { a: 11, b: 4 }))
    expect(get(blowouts, 'blowout-5').earnedAt).not.toBeNull()

    // 10 singles wins earn Lone Wolf and 10-win streak earns Unstoppable (unlocks phoenix-overdrive)
    const tenSingles = Array.from({ length: 10 }, (_, i) => game(i + 1, true, { a: 11, b: 6 }))
    expect(get(tenSingles, 'singles-10').earnedAt).not.toBeNull()
    expect(get(tenSingles, 'streak-10')).toMatchObject({ progress: 10, goal: 10, unlocksFxId: 'phoenix-overdrive' })
    expect(get(tenSingles, 'streak-10').earnedAt).not.toBeNull()

    // 3 shutouts earn Golden Pickle (unlocks golden-pickle)
    const shutouts = [game(1, true, { a: 11, b: 0 }), game(2, true, { a: 11, b: 0 }), game(3, true, { a: 11, b: 0 })]
    expect(get(shutouts, 'shutout-3')).toMatchObject({ progress: 3, goal: 3, unlocksFxId: 'golden-pickle' })
    expect(get(shutouts, 'shutout-3').earnedAt).not.toBeNull()

    // 15 partner wins earn Dynamic Duo (unlocks duo-resonance)
    const duo15 = Array.from({ length: 15 }, (_, i) => game(i + 1, true, { partner: 'p1' }))
    expect(get(duo15, 'partner-15')).toMatchObject({ progress: 15, goal: 15, unlocksFxId: 'duo-resonance' })
    expect(get(duo15, 'partner-15').earnedAt).not.toBeNull()

    // Centurion definition links obsidian-crown
    const centurion = BADGES.find((b) => b.id === 'wins-100')!
    expect(centurion.unlocksFxId).toBe('obsidian-crown')
  })
})
