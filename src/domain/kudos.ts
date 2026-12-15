/**
 * Reclub-style post-game Kudos (M18): pure tag catalog, validation,
 * per-match assignment, and player profile summarization.
 */
export type KudosCategory = 'skill' | 'community'

export type KudosTagId =
  | 'atp'
  | 'soft-game'
  | 'poaching'
  | 'overhead'
  | 'lobbing'
  | 'driving'
  | 'volleying'
  | 'returning'
  | 'dinking'
  | 'serving'
  | 'counter'
  | 'leadership'
  | 'sportsmanship'
  | 'mentoring'
  | 'improvement'
  | 'heart'
  | 'personality'
  | 'positivity'
  | 'entertainer'
  | 'style'
  | 'hosting'

export interface KudosTag {
  id: KudosTagId
  label: string
  category: KudosCategory
  description: string
}

export const MAX_KUDOS_PER_PLAYER = 3

export const KUDOS_TAGS: readonly KudosTag[] = [
  // On-court skills
  { id: 'atp', label: 'ATP', category: 'skill', description: 'Pulling off an Around-the-Post shot' },
  { id: 'soft-game', label: 'Soft Game', category: 'skill', description: 'Strong touch, resets, and drops in the kitchen' },
  { id: 'poaching', label: 'Poaching', category: 'skill', description: 'Effective net interceptions and aggressive partner cover' },
  { id: 'overhead', label: 'Overhead', category: 'skill', description: 'Reliable smashes and overhead put-aways' },
  { id: 'lobbing', label: 'Lobbing', category: 'skill', description: 'Well-placed offensive or defensive lobs' },
  { id: 'driving', label: 'Driving', category: 'skill', description: 'Powerful, accurate groundstroke drives' },
  { id: 'volleying', label: 'Volleying', category: 'skill', description: 'Crisp, fast-handed volleys at the net' },
  { id: 'returning', label: 'Returning', category: 'skill', description: 'Consistent, deep, or tough returns of serve' },
  { id: 'dinking', label: 'Dinking', category: 'skill', description: 'Patient, controlled dink rallies at the non-volley zone' },
  { id: 'serving', label: 'Serving', category: 'skill', description: 'Consistent, deep, or high-pressure serves' },
  { id: 'counter', label: 'Counter', category: 'skill', description: 'Strong blocks and counter-attacks at the net' },
  // Community & mindset
  { id: 'leadership', label: 'Leadership', category: 'community', description: 'Organizing courts, guiding partners, and setting the tone' },
  { id: 'sportsmanship', label: 'Sportsmanship', category: 'community', description: 'Fair line calls, respect, and great court etiquette' },
  { id: 'mentoring', label: 'Mentoring', category: 'community', description: 'Helping newer players learn rules, positioning, and strategy' },
  { id: 'improvement', label: 'Improvement', category: 'community', description: 'Noticeable level-up in skill or consistency' },
  { id: 'heart', label: 'Heart', category: 'community', description: 'Hustle, grit, and chasing down every ball' },
  { id: 'personality', label: 'Personality', category: 'community', description: 'Friendly, fun, and great to share the court with' },
  { id: 'positivity', label: 'Positivity', category: 'community', description: 'Bringing encouraging, upbeat energy to the session' },
  { id: 'entertainer', label: 'Entertainer', category: 'community', description: 'Making rallies and games extra fun and lively' },
  { id: 'style', label: 'Style', category: 'community', description: 'Great court outfits, flair, or swagger' },
  { id: 'hosting', label: 'Hosting', category: 'community', description: 'Organizing and running great pickleball meets' },
]

const TAG_MAP = new Map(KUDOS_TAGS.map((t) => [t.id, t]))

export interface KudosRecord {
  id: string
  matchId: string
  fromId: string
  toId: string
  tagId: KudosTagId
  createdAt: string
}

export function eligibleKudosRecipients(me: string, rosterIds: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of rosterIds) {
    if (!id || id === me || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

export function applyMatchKudos(
  existing: readonly KudosRecord[],
  input: {
    matchId: string
    fromId: string
    toId: string
    tags: readonly KudosTagId[]
    createdAt: string
  },
): KudosRecord[] {
  if (!input.matchId || !input.fromId || !input.toId || input.fromId === input.toId) return [...existing]
  const kept = existing.filter((r) => !(r.matchId === input.matchId && r.fromId === input.fromId && r.toId === input.toId))
  const uniqueTags: KudosTagId[] = []
  for (const tag of input.tags) {
    if (!TAG_MAP.has(tag) || uniqueTags.includes(tag)) continue
    uniqueTags.push(tag)
    if (uniqueTags.length >= MAX_KUDOS_PER_PLAYER) break
  }
  const added: KudosRecord[] = uniqueTags.map((tagId) => ({
    id: `${input.matchId}:${input.fromId}:${input.toId}:${tagId}`,
    matchId: input.matchId,
    fromId: input.fromId,
    toId: input.toId,
    tagId,
    createdAt: input.createdAt,
  }))
  return [...kept, ...added]
}

export function kudosGivenForMatch(
  all: readonly KudosRecord[],
  matchId: string,
  fromId: string,
): Record<string, KudosTagId[]> {
  const out: Record<string, KudosTagId[]> = {}
  for (const r of all) {
    if (r.matchId !== matchId || r.fromId !== fromId) continue
    out[r.toId] = [...(out[r.toId] ?? []), r.tagId]
  }
  return out
}

export interface KudosSummary {
  total: number
  byTag: { tag: KudosTag; count: number }[]
  byCategory: { skill: number; community: number }
}

export function summarizePlayerKudos(all: readonly KudosRecord[], playerId: string): KudosSummary {
  const counts = new Map<KudosTagId, number>()
  let skill = 0
  let community = 0
  let total = 0
  for (const r of all) {
    if (r.toId !== playerId) continue
    const tag = TAG_MAP.get(r.tagId)
    if (!tag) continue
    total++
    if (tag.category === 'skill') skill++
    else community++
    counts.set(tag.id, (counts.get(tag.id) ?? 0) + 1)
  }
  const byTag = [...counts]
    .map(([id, count]) => ({ tag: TAG_MAP.get(id)!, count }))
    .sort((a, b) => b.count - a.count || a.tag.label.localeCompare(b.tag.label))
  return { total, byTag, byCategory: { skill, community } }
}
