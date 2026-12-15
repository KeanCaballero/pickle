import { describe, expect, it } from 'vitest'
import { FX_BURST_PALETTE } from '../../src/components/ParticleOverlay'
import type { ProfileAura } from '../../src/domain/achievements'
import {
  defaultFxForAura,
  fxProgress,
  fxRarityOf,
  isFxUnlocked,
  PARTICLE_FX,
  resolveEquippedFx,
  type FxUnlockContext,
} from '../../src/domain/particleFx'

const aura = (tier: ProfileAura['tier'], level: number): ProfileAura => ({
  tier,
  label: tier === 'none' ? null : `${tier} aura`,
  badgeTitle: tier === 'none' ? null : 'Badge',
  xp: (level - 1) * 250,
  level,
})

const ctx = (overrides: Partial<FxUnlockContext> = {}): FxUnlockContext => ({
  aura: aura('none', 1),
  kudosReceived: 0,
  maxRivalMatches: 0,
  bestStreak: 0,
  seasonChampionCount: 0,
  ...overrides,
})

describe('particleFx domain (M18–M22 Cosmetic Families)', () => {
  it('defines all 27 cosmetics (4 achievement-unlocked signatures + 11 family skins + 12 upgraded classics) across 4 families', () => {
    expect(PARTICLE_FX).toHaveLength(27)
    expect(PARTICLE_FX.map((f) => f.id)).toEqual([
      'phoenix-overdrive',
      'golden-pickle',
      'duo-resonance',
      'obsidian-crown',
      'neon-court',
      'champions-arrival',
      'rally-velocity',
      'emerald-prestige',
      'bounce-theory',
      'carbon-elite',
      'holo-signature',
      'impact-frame',
      'rank-override',
      'stadium-spotlight',
      'sunset-arena',
      'solar-embers',
      'plasma-arcs',
      'frost-shards',
      'verdant-spores',
      'prism-nova',
      'tidal-mist',
      'court-sparks',
      'fan-favorite',
      'rivalry-clash',
      'hot-streak',
      'crown-fall',
      'void-aurora',
    ])
    const families = new Set(PARTICLE_FX.map((f) => f.family))
    expect([...families].sort()).toEqual(['champion', 'court', 'motion', 'prestige'])
  })

  it('unlocks effects with plain ProfileAura for backward compatibility', () => {
    const spores = PARTICLE_FX.find((f) => f.id === 'verdant-spores')!
    const frost = PARTICLE_FX.find((f) => f.id === 'frost-shards')!
    const solar = PARTICLE_FX.find((f) => f.id === 'solar-embers')!

    expect(isFxUnlocked(spores, aura('none', 1))).toBe(false)
    expect(isFxUnlocked(spores, aura('common', 1))).toBe(true)
    expect(isFxUnlocked(frost, aura('common', 2))).toBe(false)
    expect(isFxUnlocked(frost, aura('rare', 2))).toBe(true)
    expect(isFxUnlocked(solar, aura('epic', 8))).toBe(false)
    expect(isFxUnlocked(solar, aura('mythic', 12))).toBe(true)
  })

  it('unlocks new VFX via multi-track kudos, rivalry, streak, and season milestones', () => {
    const byId = (id: string) => PARTICLE_FX.find((f) => f.id === id)!

    // court-sparks: 1st badge OR 1 kudos
    expect(isFxUnlocked(byId('court-sparks'), ctx())).toBe(false)
    expect(isFxUnlocked(byId('court-sparks'), ctx({ kudosReceived: 1 }))).toBe(true)
    expect(isFxUnlocked(byId('court-sparks'), ctx({ aura: aura('common', 1) }))).toBe(true)

    // fan-favorite: 5 kudos OR Rare aura / Lvl 4
    expect(isFxUnlocked(byId('fan-favorite'), ctx({ kudosReceived: 4 }))).toBe(false)
    expect(isFxUnlocked(byId('fan-favorite'), ctx({ kudosReceived: 5 }))).toBe(true)
    expect(isFxUnlocked(byId('fan-favorite'), ctx({ aura: aura('rare', 2) }))).toBe(true)

    // rivalry-clash: 5 matches against one rival OR Rare aura / Lvl 4
    expect(isFxUnlocked(byId('rivalry-clash'), ctx({ maxRivalMatches: 4 }))).toBe(false)
    expect(isFxUnlocked(byId('rivalry-clash'), ctx({ maxRivalMatches: 5 }))).toBe(true)

    // hot-streak: 3+ win streak OR Epic aura / Lvl 8
    expect(isFxUnlocked(byId('hot-streak'), ctx({ bestStreak: 2 }))).toBe(false)
    expect(isFxUnlocked(byId('hot-streak'), ctx({ bestStreak: 3 }))).toBe(true)
    expect(isFxUnlocked(byId('hot-streak'), ctx({ aura: aura('epic', 8) }))).toBe(true)

    // crown-fall: Season Champion OR Mythic aura / Lvl 12
    expect(isFxUnlocked(byId('crown-fall'), ctx({ seasonChampionCount: 0 }))).toBe(false)
    expect(isFxUnlocked(byId('crown-fall'), ctx({ seasonChampionCount: 1 }))).toBe(true)
    expect(isFxUnlocked(byId('crown-fall'), ctx({ aura: aura('mythic', 12) }))).toBe(true)

    // void-aurora: 15 kudos OR Mythic aura / Lvl 14
    expect(isFxUnlocked(byId('void-aurora'), ctx({ kudosReceived: 14, aura: aura('epic', 11) }))).toBe(false)
    expect(isFxUnlocked(byId('void-aurora'), ctx({ kudosReceived: 15 }))).toBe(true)
    expect(isFxUnlocked(byId('void-aurora'), ctx({ aura: aura('mythic', 14) }))).toBe(true)
    expect(isFxUnlocked(byId('void-aurora'), ctx({ aura: aura('epic', 14) }))).toBe(true)
  })

  it('computes accurate unlock progress and requirement labels', () => {
    const fan = PARTICLE_FX.find((f) => f.id === 'fan-favorite')!
    const p1 = fxProgress(fan, ctx({ kudosReceived: 3 }))
    expect(p1.unlocked).toBe(false)
    expect(p1.current).toBe(3)
    expect(p1.goal).toBe(5)
    expect(p1.requirementText).toMatch(/5 kudos/i)
    expect(p1.progressLabel).toBe('3/5 kudos')

    const p2 = fxProgress(fan, ctx({ kudosReceived: 7 }))
    expect(p2.unlocked).toBe(true)
    expect(p2.current).toBe(5)
    expect(p2.goal).toBe(5)

    const crown = PARTICLE_FX.find((f) => f.id === 'crown-fall')!
    const c1 = fxProgress(crown, ctx({ seasonChampionCount: 0 }))
    expect(c1.unlocked).toBe(false)
    expect(c1.progressLabel).toBe('0/1 season title')
  })

  it('selects default FX per aura tier, maps rarity, and resolves equipped choice with FxUnlockContext', () => {
    expect(defaultFxForAura(aura('none', 1))).toBeNull()
    expect(defaultFxForAura(aura('common', 1))?.id).toBe('verdant-spores')
    expect(defaultFxForAura(aura('rare', 4))?.id).toBe('frost-shards')
    expect(defaultFxForAura(aura('epic', 8))?.id).toBe('plasma-arcs')
    expect(defaultFxForAura(aura('mythic', 12))?.id).toBe('solar-embers')

    expect(fxRarityOf('void-aurora')).toBe('mythic')
    expect(fxRarityOf('hot-streak')).toBe('epic')
    expect(fxRarityOf(null)).toBeNull()

    expect(resolveEquippedFx('prism-nova', aura('mythic', 12))?.id).toBe('prism-nova')
    expect(resolveEquippedFx('prism-nova', aura('rare', 4))?.id).toBe('frost-shards')
    expect(resolveEquippedFx('fan-favorite', ctx({ kudosReceived: 5 }))?.id).toBe('fan-favorite')
    expect(resolveEquippedFx('none', aura('mythic', 12))).toBeNull()
  })

  it('automatically unlocks signature VFX when their linked hard achievement is earned', () => {
    const phoenix = PARTICLE_FX.find((f) => f.id === 'phoenix-overdrive')!
    expect(isFxUnlocked(phoenix, ctx({ aura: aura('epic', 10) }))).toBe(false)
    expect(isFxUnlocked(phoenix, ctx({ aura: aura('common', 1), earnedBadgeIds: new Set(['streak-10']) }))).toBe(true)
    expect(fxProgress(phoenix, ctx({ earnedBadgeIds: new Set(['streak-10']) })).unlocked).toBe(true)
  })

  it('defines a themed interactive burst palette for every one of the 23 cosmetics', () => {
    for (const fx of PARTICLE_FX) {
      const pal = FX_BURST_PALETTE[fx.id]
      expect(pal, `missing burst palette for ${fx.id}`).toBeDefined()
      expect(pal.primary).toMatch(/^#/)
      expect(pal.secondary).toMatch(/^#/)
    }
  })
})
