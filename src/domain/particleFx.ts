/**
 * Profile Visual FX (M18–M22): Cosmetic Families (Court, Champion, Prestige, Motion),
 * multi-track unlocks, progress, and equip resolution.
 */
import type { BadgeRarity, ProfileAura } from './achievements'

export type ParticleFxId =
  // M25 Exclusive Achievement-Unlocked Signature VFX
  | 'phoenix-overdrive'
  | 'golden-pickle'
  | 'duo-resonance'
  | 'obsidian-crown'
  // Top 5 signature cosmetics (M22)
  | 'neon-court'
  | 'champions-arrival'
  | 'rally-velocity'
  | 'emerald-prestige'
  | 'bounce-theory'
  // Cosmetic Family Expansion (M22 Part 2)
  | 'carbon-elite'
  | 'holo-signature'
  | 'impact-frame'
  | 'rank-override'
  | 'stadium-spotlight'
  | 'sunset-arena'
  // Upgraded classics (M18 + M19)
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

export type FxFamily = 'court' | 'champion' | 'prestige' | 'motion'

export const FX_FAMILY_LABEL: Record<FxFamily, string> = {
  court: 'Court',
  champion: 'Champion',
  prestige: 'Prestige',
  motion: 'Motion',
}

export type FxUnlockTrack = 'aura' | 'kudos' | 'rivalry' | 'streak' | 'season' | 'badge'

export interface ParticleFxDef {
  id: ParticleFxId
  name: string
  family: FxFamily
  rarity: BadgeRarity
  minLevel: number
  description: string
  track: FxUnlockTrack
  goal: number
  requirementText: string
  /** When track === 'badge', the hard achievement ID that exclusively unlocks this VFX. */
  badgeId?: string
  isNew?: boolean
}

export interface FxUnlockContext {
  aura: ProfileAura
  kudosReceived: number
  maxRivalMatches: number
  bestStreak: number
  seasonChampionCount: number
  earnedBadgeIds?: ReadonlySet<string>
}

export interface FxProgress {
  unlocked: boolean
  current: number
  goal: number
  requirementText: string
  progressLabel: string
}

export const PARTICLE_FX: readonly ParticleFxDef[] = [
  // --- M25 Exclusive Achievement-Unlocked Signature Cosmetics -----------------
  {
    id: 'phoenix-overdrive',
    name: 'Phoenix Overdrive',
    family: 'champion',
    rarity: 'mythic',
    minLevel: 20,
    description: 'Blazing twin phoenix wing arcs and rising incandescent solar feathers.',
    track: 'badge',
    badgeId: 'streak-10',
    goal: 1,
    requirementText: 'Earn the Unstoppable achievement (10-win streak)',
    isNew: true,
  },
  {
    id: 'golden-pickle',
    name: 'Golden Pickle',
    family: 'champion',
    rarity: 'mythic',
    minLevel: 20,
    description: 'Radiant 24k golden pickleball core pulsing with liquid-gold shockwaves.',
    track: 'badge',
    badgeId: 'shutout-3',
    goal: 1,
    requirementText: 'Earn the Golden Pickle achievement (3 shutouts)',
    isNew: true,
  },
  {
    id: 'duo-resonance',
    name: 'Duo Resonance',
    family: 'motion',
    rarity: 'epic',
    minLevel: 12,
    description: 'Twin orbiting cyan and volt-lime spheres linked by a harmonic plasma tether.',
    track: 'badge',
    badgeId: 'partner-15',
    goal: 1,
    requirementText: 'Earn the Dynamic Duo achievement (15 partner wins)',
    isNew: true,
  },
  {
    id: 'obsidian-crown',
    name: 'Obsidian Crown',
    family: 'prestige',
    rarity: 'mythic',
    minLevel: 25,
    description: 'Obsidian royal vault with gilded crown filigree and sweeping diamond rays.',
    track: 'badge',
    badgeId: 'wins-100',
    goal: 1,
    requirementText: 'Earn the Centurion achievement (100 wins)',
    isNew: true,
  },
  // --- Top 5 Signature Cosmetics (M22) ---------------------------------------
  {
    id: 'neon-court',
    name: 'Neon Court',
    family: 'court',
    rarity: 'epic',
    minLevel: 6,
    description: 'Perspective laser pickleball court lines with pulsing kitchen sweep.',
    track: 'rivalry',
    goal: 3,
    requirementText: 'Play 3 games vs 1 rival or reach Epic aura',
    isNew: true,
  },
  {
    id: 'champions-arrival',
    name: "Champion's Arrival",
    family: 'champion',
    rarity: 'mythic',
    minLevel: 12,
    description: 'Dual golden stadium spotlights and rising metallic foil sparks.',
    track: 'season',
    goal: 1,
    requirementText: 'Win a Season Championship or reach Mythic aura',
    isNew: true,
  },
  {
    id: 'rally-velocity',
    name: 'Rally Velocity',
    family: 'motion',
    rarity: 'rare',
    minLevel: 3,
    description: 'High-speed curved pickleball trajectories with fading lime trails.',
    track: 'streak',
    goal: 2,
    requirementText: 'Reach a 2-game win streak or Rare aura',
    isNew: true,
  },
  {
    id: 'emerald-prestige',
    name: 'Emerald Prestige',
    family: 'prestige',
    rarity: 'mythic',
    minLevel: 14,
    description: 'Gilded dark-emerald hex lattice with diagonal gold specular sweep.',
    track: 'aura',
    goal: 14,
    requirementText: 'Unlock Mythic aura or reach Level 14',
    isNew: true,
  },
  {
    id: 'bounce-theory',
    name: 'Bounce Theory',
    family: 'court',
    rarity: 'epic',
    minLevel: 8,
    description: 'Physics-driven pickleball bounces spawning concentric shockwaves.',
    track: 'kudos',
    goal: 8,
    requirementText: 'Receive 8 kudos or reach Epic aura (Lvl 8)',
    isNew: true,
  },

  // --- Cosmetic Family Expansion (M22 Part 2) --------------------------------
  {
    id: 'carbon-elite',
    name: 'Carbon Elite',
    family: 'prestige',
    rarity: 'rare',
    minLevel: 5,
    description: 'Woven diagonal carbon-fiber weave with subtle metallic sheen.',
    track: 'aura',
    goal: 5,
    requirementText: 'Unlock Rare aura or reach Level 5',
    isNew: true,
  },
  {
    id: 'holo-signature',
    name: 'Holo Signature',
    family: 'prestige',
    rarity: 'mythic',
    minLevel: 16,
    description: 'Prismatic foil light ribbons sweeping across a collector finish.',
    track: 'aura',
    goal: 16,
    requirementText: 'Unlock Mythic aura or reach Level 16',
    isNew: true,
  },
  {
    id: 'impact-frame',
    name: 'Impact Frame',
    family: 'champion',
    rarity: 'epic',
    minLevel: 8,
    description: 'Sharp radial kinetic speed lines flashing from a match-point strike.',
    track: 'streak',
    goal: 4,
    requirementText: 'Reach a 4-game win streak or Epic aura (Lvl 8)',
    isNew: true,
  },
  {
    id: 'rank-override',
    name: 'Rank Override',
    family: 'champion',
    rarity: 'mythic',
    minLevel: 14,
    description: 'Ascending golden rank chevrons and crisp broadcast scanlines.',
    track: 'rivalry',
    goal: 8,
    requirementText: 'Play 8 games vs 1 rival or reach Mythic aura',
    isNew: true,
  },
  {
    id: 'stadium-spotlight',
    name: 'Stadium Spotlight',
    family: 'motion',
    rarity: 'rare',
    minLevel: 4,
    description: 'Sweeping night-court floodlight cones with drifting air motes.',
    track: 'kudos',
    goal: 3,
    requirementText: 'Receive 3 kudos or reach Rare aura (Lvl 4)',
    isNew: true,
  },
  {
    id: 'sunset-arena',
    name: 'Sunset Arena',
    family: 'motion',
    rarity: 'epic',
    minLevel: 6,
    description: 'Golden-hour court horizon waves in warm amber and coral dusk.',
    track: 'kudos',
    goal: 10,
    requirementText: 'Receive 10 kudos or reach Epic aura (Lvl 6)',
    isNew: true,
  },

  // --- Upgraded Classics (M18 + M19, 60fps Canvas Engine) --------------------
  {
    id: 'solar-embers',
    name: 'Solar Embers',
    family: 'prestige',
    rarity: 'mythic',
    minLevel: 12,
    description: 'Rising golden physics embers with glowing velocity trails.',
    track: 'aura',
    goal: 12,
    requirementText: 'Unlock Mythic aura or reach Level 12',
  },
  {
    id: 'plasma-arcs',
    name: 'Plasma Arcs',
    family: 'motion',
    rarity: 'epic',
    minLevel: 8,
    description: 'Branching violet and cyan electric arcs with live spark nodes.',
    track: 'aura',
    goal: 8,
    requirementText: 'Unlock Epic aura or reach Level 8',
  },
  {
    id: 'frost-shards',
    name: 'Frost Shards',
    family: 'motion',
    rarity: 'rare',
    minLevel: 4,
    description: 'Tumbling crystalline ice prisms with crisp specular glints.',
    track: 'aura',
    goal: 4,
    requirementText: 'Unlock Rare aura or reach Level 4',
  },
  {
    id: 'verdant-spores',
    name: 'Verdant Spores',
    family: 'motion',
    rarity: 'common',
    minLevel: 1,
    description: 'Drifting emerald court spores with soft parallax depth.',
    track: 'aura',
    goal: 1,
    requirementText: 'Earn any achievement badge',
  },
  {
    id: 'prism-nova',
    name: 'Prism Nova',
    family: 'prestige',
    rarity: 'mythic',
    minLevel: 12,
    description: 'Counter-rotating golden prism geometry and orbital stardust.',
    track: 'aura',
    goal: 12,
    requirementText: 'Unlock Mythic aura or reach Level 12',
  },
  {
    id: 'tidal-mist',
    name: 'Tidal Mist',
    family: 'motion',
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
    family: 'court',
    rarity: 'common',
    minLevel: 1,
    description: 'Fast volt-lime kitchen rally streaks with impact shockwaves.',
    track: 'kudos',
    goal: 1,
    requirementText: 'Receive 1 kudos or earn any badge',
  },
  {
    id: 'fan-favorite',
    name: 'Fan Favorite',
    family: 'motion',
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
    family: 'champion',
    rarity: 'rare',
    minLevel: 4,
    description: 'Opposing crimson and cyan bolts from heated head-to-head series.',
    track: 'rivalry',
    goal: 5,
    requirementText: 'Play 5 games vs 1 rival or reach Rare aura (Lvl 4)',
  },
  {
    id: 'hot-streak',
    name: 'Hot Streak',
    family: 'champion',
    rarity: 'epic',
    minLevel: 8,
    description: 'Blazing amber-crimson flame ribbons riding winning momentum.',
    track: 'streak',
    goal: 3,
    requirementText: 'Reach a 3-game win streak or Epic aura (Lvl 8)',
  },
  {
    id: 'crown-fall',
    name: 'Crown Fall',
    family: 'champion',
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
    family: 'prestige',
    rarity: 'mythic',
    minLevel: 14,
    description: 'Flowing emerald-violet silk aurora ribbons over subtle starlight.',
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
    case 'badge': {
      const earned = fx.badgeId && ctx.earnedBadgeIds?.has(fx.badgeId) ? 1 : 0
      return { current: earned, goal: 1, label: (c) => (c >= 1 ? 'Achievement earned' : 'Locked · Achievement') }
    }
    case 'aura':
      if (fx.rarity === 'common') {
        return { current: ctx.aura.tier === 'none' ? 0 : 1, goal: 1, label: (c, g) => `${c}/${g} badge` }
      }
      return { current: ctx.aura.level, goal: fx.minLevel, label: (c, g) => `Lvl ${c}/${g}` }
  }
}

export function isFxUnlocked(fx: ParticleFxDef, input: ProfileAura | FxUnlockContext): boolean {
  const ctx = asContext(input)
  if (fx.track === 'badge') {
    return !!fx.badgeId && !!ctx.earnedBadgeIds?.has(fx.badgeId)
  }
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

/**
 * Automatic record-based banner VFX for Top-10 ranked players who have not
 * explicitly customized or disabled their equipped VFX yet.
 */
export function defaultRankBannerFx(wins: number, losses: number): { fxId: ParticleFxId; rarity: BadgeRarity } {
  const games = wins + losses
  if (wins >= 10) return { fxId: 'solar-embers', rarity: 'mythic' }
  if (wins >= 5 || games >= 12) return { fxId: 'frost-shards', rarity: 'rare' }
  if (wins >= 2 || games >= 5) return { fxId: 'verdant-spores', rarity: 'common' }
  return { fxId: 'court-sparks', rarity: 'common' }
}
