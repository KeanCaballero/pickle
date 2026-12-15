import { describe, expect, it } from 'vitest'
import type { ProfileAura } from '../../src/domain/achievements'
import { defaultFxForAura, isFxUnlocked, PARTICLE_FX, resolveEquippedFx } from '../../src/domain/particleFx'

const aura = (tier: ProfileAura['tier'], level: number): ProfileAura => ({
  tier,
  label: tier === 'none' ? null : `${tier} aura`,
  badgeTitle: tier === 'none' ? null : 'Badge',
  xp: (level - 1) * 250,
  level,
})

describe('particleFx domain (M18)', () => {
  it('defines all 6 particle effects from the gallery', () => {
    expect(PARTICLE_FX.map((f) => f.id)).toEqual([
      'solar-embers',
      'plasma-arcs',
      'frost-shards',
      'verdant-spores',
      'prism-nova',
      'tidal-mist',
    ])
  })

  it('unlocks effects based on aura tier or level', () => {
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

  it('selects default FX per aura tier and respects explicit equipped choice or none', () => {
    expect(defaultFxForAura(aura('none', 1))).toBeNull()
    expect(defaultFxForAura(aura('common', 1))?.id).toBe('verdant-spores')
    expect(defaultFxForAura(aura('rare', 4))?.id).toBe('frost-shards')
    expect(defaultFxForAura(aura('epic', 8))?.id).toBe('plasma-arcs')
    expect(defaultFxForAura(aura('mythic', 12))?.id).toBe('solar-embers')

    expect(resolveEquippedFx('prism-nova', aura('mythic', 12))?.id).toBe('prism-nova')
    expect(resolveEquippedFx('prism-nova', aura('rare', 4))?.id).toBe('frost-shards')
    expect(resolveEquippedFx('none', aura('mythic', 12))).toBeNull()
  })
})
