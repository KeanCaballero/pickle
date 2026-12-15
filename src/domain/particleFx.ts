/**
 * Profile Particle FX (M18): pure catalog and unlock/equip resolution.
 */
import type { BadgeRarity, ProfileAura } from './achievements'

export type ParticleFxId =
  | 'solar-embers'
  | 'plasma-arcs'
  | 'frost-shards'
  | 'verdant-spores'
  | 'prism-nova'
  | 'tidal-mist'

export interface ParticleFxDef {
  id: ParticleFxId
  name: string
  rarity: BadgeRarity
  minLevel: number
  description: string
}

export const PARTICLE_FX: readonly ParticleFxDef[] = [
  { id: 'solar-embers', name: 'Solar Embers', rarity: 'mythic', minLevel: 12, description: 'Floating golden embers rising across your profile.' },
  { id: 'plasma-arcs', name: 'Plasma Arcs', rarity: 'epic', minLevel: 8, description: 'Crackling violet and cyan energy arcs.' },
  { id: 'frost-shards', name: 'Frost Shards', rarity: 'rare', minLevel: 4, description: 'Drifting crystalline frost shards.' },
  { id: 'verdant-spores', name: 'Verdant Spores', rarity: 'common', minLevel: 1, description: 'Soft glowing emerald spores.' },
  { id: 'prism-nova', name: 'Prism Nova', rarity: 'mythic', minLevel: 12, description: 'Rotating geometric golden prism star.' },
  { id: 'tidal-mist', name: 'Tidal Mist', rarity: 'epic', minLevel: 8, description: 'Flowing iridescent violet-cyan wave mist.' },
]

const RARITY_RANK: Record<BadgeRarity, number> = { common: 1, rare: 2, epic: 3, mythic: 4 }

export function isFxUnlocked(fx: ParticleFxDef, aura: ProfileAura): boolean {
  if (aura.tier === 'none') return false
  return RARITY_RANK[aura.tier] >= RARITY_RANK[fx.rarity] || aura.level >= fx.minLevel
}

export function defaultFxForAura(aura: ProfileAura): ParticleFxDef | null {
  switch (aura.tier) {
    case 'mythic':
      return PARTICLE_FX.find((f) => f.id === 'solar-embers')!
    case 'epic':
      return PARTICLE_FX.find((f) => f.id === 'plasma-arcs')!
    case 'rare':
      return PARTICLE_FX.find((f) => f.id === 'frost-shards')!
    case 'common':
      return PARTICLE_FX.find((f) => f.id === 'verdant-spores')!
    default:
      return null
  }
}

export function resolveEquippedFx(equipped: ParticleFxId | 'none' | null, aura: ProfileAura): ParticleFxDef | null {
  if (equipped === 'none') return null
  if (equipped) {
    const found = PARTICLE_FX.find((f) => f.id === equipped)
    if (found && isFxUnlocked(found, aura)) return found
  }
  return defaultFxForAura(aura)
}
