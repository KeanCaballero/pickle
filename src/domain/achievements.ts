/**
 * Achievements (M11): badges worked out from a player's finished games, on the
 * phone. Games are replayed in finish order (then match id), so a badge's
 * `earnedAt` is the finish time of the game that reached its goal, whatever
 * order the history arrived in. Pure: no React, no IO.
 */
import type { TeamId, Teams } from './types'

export interface AchievementMatch {
  id: string
  finished_at: string
  winner: TeamId | null
  score_a: number
  score_b: number
  teams: Teams
}

export type BadgeRarity = 'common' | 'rare' | 'epic' | 'mythic'

export interface Badge {
  id: string
  title: string
  description: string
  goal: number
  rarity: BadgeRarity
  xp: number
  /** Optional exclusive Profile VFX automatically unlocked when this achievement is earned. */
  unlocksFxId?: string
  /** 0…goal. */
  progress: number
  /** Finish time of the game that earned it; null while locked. */
  earnedAt: string | null
}

type Def = Pick<Badge, 'id' | 'title' | 'description' | 'goal' | 'rarity' | 'xp' | 'unlocksFxId'>

export const BADGES: readonly Def[] = [
  { id: 'first-win', title: 'First win', description: 'Win a game.', goal: 1, rarity: 'common', xp: 100 },
  { id: 'games-10', title: '10 games', description: 'Finish 10 games.', goal: 10, rarity: 'common', xp: 250 },
  { id: 'games-50', title: '50 games', description: 'Finish 50 games.', goal: 50, rarity: 'rare', xp: 500 },
  { id: 'games-100', title: '100 games', description: 'Finish 100 games.', goal: 100, rarity: 'epic', xp: 1200 },
  { id: 'wins-10', title: '10 wins', description: 'Win 10 games.', goal: 10, rarity: 'rare', xp: 350 },
  { id: 'wins-50', title: '50 wins', description: 'Win 50 games.', goal: 50, rarity: 'epic', xp: 1500 },
  { id: 'streak-5', title: '5 in a row', description: 'Win 5 games in a row.', goal: 5, rarity: 'epic', xp: 600 },
  { id: 'shutout', title: 'Shutout', description: 'Win a game where the other side scores 0.', goal: 1, rarity: 'mythic', xp: 2500 },
  { id: 'nail-biter', title: 'Nail-biter', description: 'Win a game by exactly 2 points.', goal: 1, rarity: 'rare', xp: 400 },
  { id: 'partner-5', title: 'Perfect partner', description: 'Win 5 doubles games with the same partner.', goal: 5, rarity: 'rare', xp: 500 },
  { id: 'mixer', title: 'Mixer', description: 'Play doubles with 10 different partners.', goal: 10, rarity: 'rare', xp: 500 },
  // M25 Prestige & High-Skill Achievements
  { id: 'deuce-master', title: 'Deuce Ice', description: 'Win 3 overtime games (12+ points, both sides 10+).', goal: 3, rarity: 'epic', xp: 800 },
  { id: 'blowout-5', title: 'Dominator', description: 'Win 5 games by 6 or more points.', goal: 5, rarity: 'rare', xp: 550 },
  { id: 'singles-10', title: 'Lone Wolf', description: 'Win 10 singles games.', goal: 10, rarity: 'rare', xp: 500 },
  { id: 'streak-10', title: 'Unstoppable', description: 'Win 10 games in a row.', goal: 10, rarity: 'mythic', xp: 3000, unlocksFxId: 'phoenix-overdrive' },
  { id: 'shutout-3', title: 'Golden Pickle', description: 'Win 3 shutout games (opponent scores 0).', goal: 3, rarity: 'mythic', xp: 3500, unlocksFxId: 'golden-pickle' },
  { id: 'partner-15', title: 'Dynamic Duo', description: 'Win 15 doubles games with the same partner.', goal: 15, rarity: 'epic', xp: 1200, unlocksFxId: 'duo-resonance' },
  { id: 'wins-100', title: 'Centurion', description: 'Win 100 games.', goal: 100, rarity: 'mythic', xp: 4000, unlocksFxId: 'obsidian-crown' },
]

const RARITY_RANK: Record<BadgeRarity, number> = { common: 1, rare: 2, epic: 3, mythic: 4 }

export interface ProfileAura {
  tier: 'none' | BadgeRarity
  label: string | null
  badgeTitle: string | null
  xp: number
  level: number
}

const AURA_LABELS: Record<BadgeRarity, string> = {
  common: 'Starter aura',
  rare: 'Rare aura',
  epic: 'Epic aura',
  mythic: 'Mythic aura',
}

/** Derives a player's profile aura tier, XP, and level from their earned badges. */
export function profileAura(badges: readonly Badge[]): ProfileAura {
  const earned = badges.filter((b) => b.earnedAt)
  const xp = earned.reduce((sum, b) => sum + b.xp, 0)
  const level = Math.floor(xp / 250) + 1
  if (earned.length === 0) return { tier: 'none', label: null, badgeTitle: null, xp, level }
  const top = [...earned].sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity] || b.xp - a.xp)[0]!
  return {
    tier: top.rarity,
    label: AURA_LABELS[top.rarity],
    badgeTitle: top.title,
    xp,
    level,
  }
}

export function achievements(matches: readonly AchievementMatch[], playerId: string): Badge[] {
  const badges = new Map(BADGES.map((d) => [d.id, { ...d, progress: 0, earnedAt: null } as Badge]))
  /** Raise a badge's progress to `value`; the first game to reach the goal earns it. */
  const reach = (id: string, value: number, at: string) => {
    const b = badges.get(id)!
    if (value > b.progress) b.progress = Math.min(value, b.goal)
    if (!b.earnedAt && b.progress >= b.goal) b.earnedAt = at
  }

  const ordered = [...matches]
    .filter((m) => m.winner && m.finished_at)
    .sort((a, b) => a.finished_at.localeCompare(b.finished_at) || a.id.localeCompare(b.id))

  let games = 0
  let wins = 0
  let run = 0
  let deuceWins = 0
  let blowouts = 0
  let singlesWins = 0
  let shutouts = 0
  const partnerWins = new Map<string, number>()
  const partners = new Set<string>()

  for (const m of ordered) {
    const side: TeamId | null = m.teams.A.includes(playerId) ? 'A' : m.teams.B.includes(playerId) ? 'B' : null
    if (!side) continue
    const won = m.winner === side
    const mine = side === 'A' ? m.score_a : m.score_b
    const theirs = side === 'A' ? m.score_b : m.score_a
    const partner = m.teams[side].find((p) => p !== playerId)
    const at = m.finished_at

    games++
    reach('games-10', games, at)
    reach('games-50', games, at)
    reach('games-100', games, at)
    run = won ? run + 1 : 0
    reach('streak-5', run, at)
    reach('streak-10', run, at)
    if (partner) {
      partners.add(partner)
      reach('mixer', partners.size, at)
    }
    if (!won) continue
    wins++
    reach('first-win', wins, at)
    reach('wins-10', wins, at)
    reach('wins-50', wins, at)
    reach('wins-100', wins, at)
    if (theirs === 0) {
      shutouts++
      reach('shutout', shutouts, at)
      reach('shutout-3', shutouts, at)
    }
    if (mine - theirs === 2) reach('nail-biter', 1, at)
    if (mine >= 12 && theirs >= 10) {
      deuceWins++
      reach('deuce-master', deuceWins, at)
    }
    if (mine - theirs >= 6) {
      blowouts++
      reach('blowout-5', blowouts, at)
    }
    if (!partner && m.teams[side].length === 1) {
      singlesWins++
      reach('singles-10', singlesWins, at)
    }
    if (partner) {
      const w = (partnerWins.get(partner) ?? 0) + 1
      partnerWins.set(partner, w)
      reach('partner-5', w, at)
      reach('partner-15', w, at)
    }
  }
  return [...badges.values()]
}
