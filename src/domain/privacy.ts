/**
 * Player privacy settings & safe JSON data export domain logic (M28).
 * Explicitly excludes sensitive fields (PINs, hashes, tokens, private join codes).
 */

export interface PrivacySettings {
  showOnOverallRankings: boolean
  showRankingsVfx: boolean
  allowKudos: boolean
}

export const DEFAULT_PRIVACY: PrivacySettings = {
  showOnOverallRankings: true,
  showRankingsVfx: true,
  allowKudos: true,
}

const PRIVACY_KEY = (playerId: string) => `pickle.privacy.v1.${playerId}`

export function loadPrivacySettings(playerId: string): PrivacySettings {
  if (!playerId) return { ...DEFAULT_PRIVACY }
  try {
    const raw = localStorage.getItem(PRIVACY_KEY(playerId))
    if (!raw) return { ...DEFAULT_PRIVACY }
    const parsed = JSON.parse(raw) as Partial<PrivacySettings>
    return {
      showOnOverallRankings: typeof parsed.showOnOverallRankings === 'boolean' ? parsed.showOnOverallRankings : true,
      showRankingsVfx: typeof parsed.showRankingsVfx === 'boolean' ? parsed.showRankingsVfx : true,
      allowKudos: typeof parsed.allowKudos === 'boolean' ? parsed.allowKudos : true,
    }
  } catch {
    return { ...DEFAULT_PRIVACY }
  }
}

export function savePrivacySettings(playerId: string, next: PrivacySettings) {
  if (!playerId) return
  localStorage.setItem(PRIVACY_KEY(playerId), JSON.stringify(next))
}

export interface ExportablePlayer {
  id: string
  display_name: string
  avatar: string
  created_at: string
  equipped_fx?: string | null
  pin_hash?: string
  pin?: string
}

export interface ExportableGroup {
  id: string
  name: string
  created_at: string
  join_code?: string
}

export interface ExportableMatch {
  id: string
  group_id: string | null
  format: string
  status: string
  score_a: number
  score_b: number
  winner: string | null
  finished_at: string | null
}

export interface PlayerDataExport {
  schema_version: 'pickle-export-v1'
  exported_at: string
  profile: {
    id: string
    display_name: string
    avatar: string
    created_at: string
    equipped_fx: string | null
  }
  privacy: PrivacySettings
  groups: { id: string; name: string; created_at: string }[]
  matches: ExportableMatch[]
  summary: {
    total_groups: number
    completed_matches: number
  }
}

export function buildPlayerDataExport(input: {
  player: ExportablePlayer
  privacy: PrivacySettings
  groups: ExportableGroup[]
  matches: ExportableMatch[]
  now?: Date
}): PlayerDataExport {
  const completed = input.matches.filter((m) => m.status === 'completed')
  return {
    schema_version: 'pickle-export-v1',
    exported_at: (input.now ?? new Date()).toISOString(),
    profile: {
      id: input.player.id,
      display_name: input.player.display_name,
      avatar: input.player.avatar,
      created_at: input.player.created_at,
      equipped_fx: input.player.equipped_fx ?? null,
    },
    privacy: { ...input.privacy },
    groups: input.groups.map((g) => ({
      id: g.id,
      name: g.name,
      created_at: g.created_at,
    })),
    matches: completed.map((m) => ({
      id: m.id,
      group_id: m.group_id,
      format: m.format,
      status: m.status,
      score_a: m.score_a,
      score_b: m.score_b,
      winner: m.winner,
      finished_at: m.finished_at,
    })),
    summary: {
      total_groups: input.groups.length,
      completed_matches: completed.length,
    },
  }
}

export function exportFilename(displayName: string, now = new Date()): string {
  const slug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'player'
  const day = now.toISOString().slice(0, 10)
  return `pickle-data-${slug}-${day}.json`
}
