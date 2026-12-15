/**
 * Profile Particle FX (M18 + M19): pure catalog, multi-track unlocks, progress,
 * and equip resolution.
 */
import type { BadgeRarity, ProfileAura } from './achievements'

export type ParticleFxId =
  | 'solar-embers'
  | 'plasma-arcs'
  | 'frost-shards'
  | 'verdant-spores'
  | 'prism-nova'
  | 'tidal-mist'
  | 'court-sparks'
  | 'fan-favorite'
  | 'rivalry-clash'
  | 'hot-streak'
  | 'crown-fall'
  | 'void-aurora'

export type FxUnlockTrack = 'aura' | 'kudos' | 'rivalry' | 'streak' | 'season'

export interface ParticleFxDef {
  id: ParticleFxId
  name: string
  rarity: BadgeRarity
  minLevel: number
  description: string
  track: FxUnlockTrack
  goal: number
  requirementText: string
}

export interface FxUnlockContext {
  aura: ProfileAura
  kudosReceived: number
  maxRivalMatches: number
  bestStreak: number
  seasonChampionCount: number
}

export interface FxProgress {
  unlocked: boolean
  current: number
  goal: number
  requirementText: string
  progressLabel: string
}

export const PARTICLE_FX: readonly ParticleFxDef[] = [
  {
    id: 'solar-embers',
    name: 'Solar Embers',
    rarity: 'mythic',
    minLevel: 12,
    description: 'Rising golden embers and starburst sparks across your profile.',
    track: 'aura',
    goal: 12,
    requirementText: 'Unlock Mythic aura or reach Level 12',
  },
  {
    id: 'plasma-arcs',
    name: 'Plasma Arcs',
    rarity: 'epic',
    minLevel: 8,
    description: 'Crackling violet and cyan electric arcs with neon sparks.',
    track: 'aura',
    goal: 8,
    requirementText: 'Unlock Epic aura or reach Level 8',
  },
  {
    id: 'frost-shards',
    name: 'Frost Shards',
    rarity: 'rare',
    minLevel: 4,
    description: 'Drifting crystalline ice shards and winter gleam.',
    track: 'aura',
    goal: 4,
    requirementText: 'Unlock Rare aura or reach Level 4',
  },
  {
    id: 'verdant-spores',
    name: 'Verdant Spores',
    rarity: 'common',
    minLevel: 1,
    description: 'Glowing emerald firefly spores in gentle court drift.',
    track: 'aura',
    goal: 1,
    requirementText: 'Earn any achievement badge',
  },
  {
    id: 'prism-nova',
    name: 'Prism Nova',
    rarity: 'mythic',
    minLevel: 12,
    description: 'Counter-rotating golden prism geometry and radial flares.',
    track: 'aura',
    goal: 12,
    requirementText: 'Unlock Mythic aura or reach Level 12',
  },
  {
    id: 'tidal-mist',
    name: 'Tidal Mist',
    rarity: 'epic',
    minLevel: 8,
    description: 'Layered iridescent violet-cyan wave currents and droplets.',
    track: 'aura',
    goal: 8,
    requirementText: 'Unlock Epic aura or reach Level 8',
  },
  {
    id: 'court-sparks',
    name: 'Court Sparks',
    rarity: 'common',
    minLevel: 1,
    description: 'Crisp volt-lime court sparks from fast kitchen rallies.',
    track: 'kudos',
    goal: 1,
    requirementText: 'Receive 1 kudos or earn any badge',
  },
  {
    id: 'fan-favorite',
    name: 'Fan Favorite',
    rarity: 'rare',
    minLevel: 4,
    description: 'Warm coral and teal burst celebrated by teammates and rivals.',
    track: 'kudos',
    goal: 5,
    requirementText: 'Receive 5 kudos or reach Rare aura (Lvl 4)',
  },
  {
    id: 'rivalry-clash',
    name: 'Rivalry Clash',
    rarity: 'rare',
    minLevel: 4,
    description: 'Facing crimson-and-cyan bolts from heated head-to-head series.',
    track: 'rivalry',
    goal: 5,
    requirementText: 'Play 5 games vs 1 rival or reach Rare aura (Lvl 4)',
  },
  {
    id: 'hot-streak',
    name: 'Hot Streak',
    rarity: 'epic',
    minLevel: 8,
    description: 'Blazing amber-magenta flame ribbons riding winning momentum.',
    track: 'streak',
    goal: 3,
    requirementText: 'Reach a 3-game win streak or Epic aura (Lvl 8)',
  },
  {
    id: 'crown-fall',
    name: 'Crown Fall',
    rarity: 'mythic',
    minLevel: 12,
    description: 'Regal golden crowns and celebratory metallic foil shards.',
    track: 'season',
    goal: 1,
    requirementText: 'Win a Season Championship or reach Mythic aura',
  },
  {
    id: 'void-aurora',
    name: 'Void Aurora',
    rarity: 'mythic',
    minLevel: 14,
    description: 'Cosmic emerald-violet aurora ribbons with twinkling starlight.',
    track: 'kudos',
    goal: 15,
    requirementText: 'Receive 15 kudos or reach Mythic aura / Level 14',
  },
]

const RARITY_RANK: Record<BadgeRarity, number> = { common: 1, rare: 2, epic: 3, mythic: 4 }
const FX_MAP = new Map(PARTICLE_FX.map((f) => [f.id, f]))

export function emptyFxContext(aura: ProfileAura): FxUnlockContext {
  return {
    aura,
    kudosReceived: 0,
    maxRivalMatches: 0,
    bestStreak: 0,
    seasonChampionCount: 0,
  }
}

function asContext(input: ProfileAura | FxUnlockContext): FxUnlockContext {
  return 'aura' in input ? input : emptyFxContext(input)
}

function trackProgress(fx: ParticleFxDef, ctx: FxUnlockContext): { current: number; goal: number; label: (c: number, g: number) => string } {
  switch (fx.track) {
    case 'kudos':
      return { current: ctx.kudosReceived, goal: fx.goal, label: (c, g) => `${c}/${g} kudos` }
    case 'rivalry':
      return { current: ctx.maxRivalMatches, goal: fx.goal, label: (c, g) => `${c}/${g} rival games` }
    case 'streak':
      return { current: ctx.bestStreak, goal: fx.goal, label: (c, g) => `${c}/${g} streak` }
    case 'season':
      return { current: ctx.seasonChampionCount, goal: fx.goal, label: (c, g) => `${c}/${g} season title` }
    case 'aura':
      if (fx.rarity === 'common') {
        return { current: ctx.aura.tier === 'none' ? 0 : 1, goal: 1, label: (c, g) => `${c}/${g} badge` }
      }
      return { current: ctx.aura.level, goal: fx.minLevel, label: (c, g) => `Lvl ${c}/${g}` }
  }
}

export function isFxUnlocked(fx: ParticleFxDef, input: ProfileAura | FxUnlockContext): boolean {
  const ctx = asContext(input)
  const byAura =
    ctx.aura.tier !== 'none' && (RARITY_RANK[ctx.aura.tier] >= RARITY_RANK[fx.rarity] || ctx.aura.level >= fx.minLevel)
  if (byAura) return true
  if (fx.track === 'aura') return false
  const t = trackProgress(fx, ctx)
  return t.current >= t.goal
}

export function fxProgress(fx: ParticleFxDef, input: ProfileAura | FxUnlockContext): FxProgress {
  const ctx = asContext(input)
  const unlocked = isFxUnlocked(fx, ctx)
  const t = trackProgress(fx, ctx)
  const clamped = unlocked ? t.goal : Math.min(t.goal, Math.max(0, t.current))
  return {
    unlocked,
    current: clamped,
    goal: t.goal,
    requirementText: fx.requirementText,
    progressLabel: t.label(clamped, t.goal),
  }
}

export function fxRarityOf(id: ParticleFxId | 'none' | null | undefined): BadgeRarity | null {
  if (!id || id === 'none') return null
  return FX_MAP.get(id)?.rarity ?? null
}

export function defaultFxForAura(aura: ProfileAura): ParticleFxDef | null {
  switch (aura.tier) {
    case 'mythic':
      return FX_MAP.get('solar-embers')!
    case 'epic':
      return FX_MAP.get('plasma-arcs')!
    case 'rare':
      return FX_MAP.get('frost-shards')!
    case 'common':
      return FX_MAP.get('verdant-spores')!
    default:
      return null
  }
}

export function resolveEquippedFx(
  equipped: ParticleFxId | 'none' | null,
  input: ProfileAura | FxUnlockContext,
): ParticleFxDef | null {
  if (equipped === 'none') return null
  const ctx = asContext(input)
  if (equipped) {
    const found = FX_MAP.get(equipped)
    if (found && isFxUnlocked(found, ctx)) return found
  }
  return defaultFxForAura(ctx.aura)
}
