/**
 * Branded Share Cards (M15): pure data builders + SVG card renderer.
 * All cards derive strictly from completed, eligible PICKLE data.
 */
import type { BadgeRarity } from './achievements'
import type { ParticleFxId } from './particleFx'
import { CHAMPION_MIN_MATCHES } from './seasons'
import type { RivalryLabel } from './rivalry'
import type { MatchFormat, TeamId } from './types'

export type ShareCardSize = 'portrait' | 'square'

export const SHARE_CARD_DIMENSIONS: Record<ShareCardSize, { width: number; height: number }> = {
  portrait: { width: 1080, height: 1350 },
  square: { width: 1080, height: 1080 },
}

export type ShareCardPayload =
  | {
      kind: 'match'
      format: MatchFormat
      finishedAt: string
      winner: TeamId
      teamA: string[]
      teamB: string[]
      scoreA: number
      scoreB: number
      groupName?: string
    }
  | {
      kind: 'head_to_head'
      playerA: string
      playerB: string
      winsA: number
      winsB: number
      total: number
      winRateA: number
      winRateB: number
      label: RivalryLabel
      groupName?: string
      auraTier?: BadgeRarity
      fxId?: ParticleFxId | null
    }
  | {
      kind: 'season_champion'
      groupName: string
      seasonName: string
      championName: string
      rating: number
      wins: number
      losses: number
      rank: 1
      auraTier?: BadgeRarity
      fxId?: ParticleFxId | null
    }
  | {
      kind: 'best_duo'
      playerA: string
      playerB: string
      wins: number
      losses: number
      games: number
      winRate: number
      groupName?: string
      auraTier?: BadgeRarity
      fxId?: ParticleFxId | null
    }
  | {
      kind: 'achievement'
      playerName: string
      title: string
      description: string
      earnedAt: string
      auraTier?: BadgeRarity
      fxId?: ParticleFxId | null
    }
  | {
      kind: 'player_profile'
      playerName: string
      avatar: string
      rating: number
      rank: number | null
      wins: number
      losses: number
      winRate: number | null
      level: number
      auraLabel: string | null
      titles: number
      topKudos: { label: string; count: number }[]
      auraTier?: BadgeRarity
      fxId?: ParticleFxId | null
    }

export function buildMatchCard(input: {
  completed: boolean
  format: MatchFormat
  finishedAt: string | null
  winner: TeamId | null
  teamA: string[]
  teamB: string[]
  scoreA: number
  scoreB: number
  groupName?: string
}): ShareCardPayload | null {
  if (!input.completed || !input.winner || !input.finishedAt) return null
  if (input.teamA.length === 0 || input.teamB.length === 0) return null
  return {
    kind: 'match',
    format: input.format,
    finishedAt: input.finishedAt,
    winner: input.winner,
    teamA: input.teamA,
    teamB: input.teamB,
    scoreA: input.scoreA,
    scoreB: input.scoreB,
    groupName: input.groupName,
  }
}

export function buildHeadToHeadCard(input: {
  playerA: string
  playerB: string
  winsA: number
  winsB: number
  label?: RivalryLabel
  groupName?: string
  auraTier?: BadgeRarity
  fxId?: ParticleFxId | null
}): ShareCardPayload | null {
  const total = input.winsA + input.winsB
  if (total <= 0) return null
  return {
    kind: 'head_to_head',
    playerA: input.playerA,
    playerB: input.playerB,
    winsA: input.winsA,
    winsB: input.winsB,
    total,
    winRateA: Math.round((input.winsA / total) * 100),
    winRateB: Math.round((input.winsB / total) * 100),
    label: input.label ?? null,
    groupName: input.groupName,
    auraTier: input.auraTier,
    fxId: input.fxId,
  }
}

export function buildSeasonChampionCard(input: {
  groupName: string
  seasonName: string
  championName: string
  rating: number
  wins: number
  losses: number
  auraTier?: BadgeRarity
  fxId?: ParticleFxId | null
}): ShareCardPayload | null {
  if (input.wins + input.losses < CHAMPION_MIN_MATCHES) return null
  return {
    kind: 'season_champion',
    groupName: input.groupName,
    seasonName: input.seasonName,
    championName: input.championName,
    rating: input.rating,
    wins: input.wins,
    losses: input.losses,
    rank: 1,
    auraTier: input.auraTier,
    fxId: input.fxId,
  }
}

export function buildBestDuoCard(input: {
  playerA: string
  playerB: string
  wins: number
  losses: number
  groupName?: string
  auraTier?: BadgeRarity
  fxId?: ParticleFxId | null
}): ShareCardPayload | null {
  const games = input.wins + input.losses
  if (games < 3) return null
  return {
    kind: 'best_duo',
    playerA: input.playerA,
    playerB: input.playerB,
    wins: input.wins,
    losses: input.losses,
    games,
    winRate: Math.round((input.wins / games) * 100),
    groupName: input.groupName,
    auraTier: input.auraTier,
    fxId: input.fxId,
  }
}

export function buildAchievementCard(input: {
  playerName: string
  title: string
  description: string
  earnedAt: string | null
  auraTier?: BadgeRarity
  fxId?: ParticleFxId | null
}): ShareCardPayload | null {
  if (!input.earnedAt) return null
  return {
    kind: 'achievement',
    playerName: input.playerName,
    title: input.title,
    description: input.description,
    earnedAt: input.earnedAt,
    auraTier: input.auraTier,
    fxId: input.fxId,
  }
}

export function buildPlayerProfileCard(input: {
  playerName: string
  avatar: string
  rating: number
  rank: number | null
  wins: number
  losses: number
  level: number
  auraLabel: string | null
  titles?: number
  topKudos?: { label: string; count: number }[]
  auraTier?: BadgeRarity
  fxId?: ParticleFxId | null
}): ShareCardPayload | null {
  const name = input.playerName.trim()
  if (!name) return null
  const games = input.wins + input.losses
  return {
    kind: 'player_profile',
    playerName: name,
    avatar: input.avatar || '🥒',
    rating: input.rating,
    rank: input.rank,
    wins: input.wins,
    losses: input.losses,
    winRate: games > 0 ? Math.round((input.wins / games) * 100) : null,
    level: input.level,
    auraLabel: input.auraLabel,
    titles: input.titles ?? 0,
    topKudos: (input.topKudos ?? []).slice(0, 3),
    auraTier: input.auraTier,
    fxId: input.fxId,
  }
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'card'

export function shareCardFilename(card: ShareCardPayload, _size: ShareCardSize = 'portrait'): string {
  switch (card.kind) {
    case 'match':
      return `pickle-match-${slug(card.teamA.join('-'))}-vs-${slug(card.teamB.join('-'))}.png`
    case 'head_to_head':
      return `pickle-rivalry-${slug(card.playerA)}-vs-${slug(card.playerB)}.png`
    case 'season_champion':
      return `pickle-champion-${slug(card.groupName)}-${slug(card.seasonName)}.png`
    case 'best_duo':
      return `pickle-duo-${slug(card.playerA)}-${slug(card.playerB)}.png`
    case 'achievement':
      return `pickle-badge-${slug(card.title)}-${slug(card.playerName)}.png`
    case 'player_profile':
      return `pickle-profile-${slug(card.playerName)}.png`
  }
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

const formatDay = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const FONT = "'Archivo Variable', 'Archivo', system-ui, -apple-system, sans-serif"

function tagLabel(kind: ShareCardPayload['kind']): string {
  switch (kind) {
    case 'match':
      return 'MATCH RESULT'
    case 'head_to_head':
      return 'HEAD TO HEAD'
    case 'season_champion':
      return 'SEASON CHAMPION'
    case 'best_duo':
      return 'BEST DUO'
    case 'achievement':
      return 'ACHIEVEMENT'
    case 'player_profile':
      return 'PLAYER CARD'
  }
}

function renderBody(card: ShareCardPayload, width: number, height: number): string {
  const sq = height === 1080
  const cy = sq ? 540 : 660

  if (card.kind === 'match') {
    const aWon = card.winner === 'A'
    const bWon = card.winner === 'B'
    const nameA = esc(cut(card.teamA.join(' & '), 24))
    const nameB = esc(cut(card.teamB.join(' & '), 24))
    const meta = esc(`${card.format === 'doubles' ? 'DOUBLES' : 'SINGLES'}${card.groupName ? ` · ${cut(card.groupName, 24).toUpperCase()}` : ''}`)
    const yA = sq ? 260 : 320
    const boxH = sq ? 230 : 280
    const yB = yA + boxH + 28
    return `
      <text x="72" y="${yA - 28}" fill="#a3a89f" font-size="24" font-weight="700" letter-spacing="2">${meta}</text>
      <rect x="72" y="${yA}" width="${width - 144}" height="${boxH}" rx="32" fill="${aWon ? '#cff26b' : '#1b1e1b'}" stroke="${aWon ? '#cff26b' : '#2c302c'}" stroke-width="2" />
      <text x="112" y="${yA + 62}" fill="${aWon ? '#111311' : '#a3a89f'}" font-size="22" font-weight="800" letter-spacing="2">${aWon ? 'WINNER' : 'TEAM A'}</text>
      <text x="112" y="${yA + (sq ? 148 : 176)}" fill="${aWon ? '#111311' : '#f4f1e8'}" font-size="44" font-weight="800">${nameA}</text>
      <text x="${width - 112}" y="${yA + (sq ? 164 : 196)}" text-anchor="end" fill="${aWon ? '#111311' : '#f4f1e8'}" font-size="${sq ? 120 : 144}" font-weight="900">${card.scoreA}</text>

      <rect x="72" y="${yB}" width="${width - 144}" height="${boxH}" rx="32" fill="${bWon ? '#cff26b' : '#1b1e1b'}" stroke="${bWon ? '#cff26b' : '#2c302c'}" stroke-width="2" />
      <text x="112" y="${yB + 62}" fill="${bWon ? '#111311' : '#a3a89f'}" font-size="22" font-weight="800" letter-spacing="2">${bWon ? 'WINNER' : 'TEAM B'}</text>
      <text x="112" y="${yB + (sq ? 148 : 176)}" fill="${bWon ? '#111311' : '#f4f1e8'}" font-size="44" font-weight="800">${nameB}</text>
      <text x="${width - 112}" y="${yB + (sq ? 164 : 196)}" text-anchor="end" fill="${bWon ? '#111311' : '#f4f1e8'}" font-size="${sq ? 120 : 144}" font-weight="900">${card.scoreB}</text>

      <text x="72" y="${height - 130}" fill="#a3a89f" font-size="26" font-weight="600">${esc(formatDay(card.finishedAt))}</text>
    `
  }

  if (card.kind === 'head_to_head') {
    const pA = esc(cut(card.playerA, 16))
    const pB = esc(cut(card.playerB, 16))
    const top = sq ? 240 : 300
    const cardH = sq ? 420 : 520
    const colW = (width - 144 - 28) / 2
    const aLeads = card.winsA > card.winsB
    const bLeads = card.winsB > card.winsA
    return `
      ${card.label ? `<rect x="72" y="${top - 58}" width="240" height="40" rx="20" fill="${card.label === 'Close rivalry' ? '#ff7a2f' : '#232723'}" />
      <text x="192" y="${top - 31}" text-anchor="middle" fill="${card.label === 'Close rivalry' ? '#111311' : '#f4f1e8'}" font-size="20" font-weight="800" letter-spacing="1.5">${esc(card.label.toUpperCase())}</text>` : ''}
      <rect x="72" y="${top}" width="${colW}" height="${cardH}" rx="32" fill="${aLeads ? '#cff26b' : '#1b1e1b'}" />
      <text x="${72 + colW / 2}" y="${top + 80}" text-anchor="middle" fill="${aLeads ? '#111311' : '#f4f1e8'}" font-size="38" font-weight="800">${pA}</text>
      <text x="${72 + colW / 2}" y="${top + (sq ? 255 : 310)}" text-anchor="middle" fill="${aLeads ? '#111311' : '#f4f1e8'}" font-size="${sq ? 148 : 176}" font-weight="900">${card.winsA}</text>
      <text x="${72 + colW / 2}" y="${top + (sq ? 335 : 400)}" text-anchor="middle" fill="${aLeads ? '#111311' : '#a3a89f'}" font-size="28" font-weight="700">${card.winRateA}% WIN RATE</text>

      <rect x="${72 + colW + 28}" y="${top}" width="${colW}" height="${cardH}" rx="32" fill="${bLeads ? '#cff26b' : '#1b1e1b'}" />
      <text x="${72 + colW + 28 + colW / 2}" y="${top + 80}" text-anchor="middle" fill="${bLeads ? '#111311' : '#f4f1e8'}" font-size="38" font-weight="800">${pB}</text>
      <text x="${72 + colW + 28 + colW / 2}" y="${top + (sq ? 255 : 310)}" text-anchor="middle" fill="${bLeads ? '#111311' : '#f4f1e8'}" font-size="${sq ? 148 : 176}" font-weight="900">${card.winsB}</text>
      <text x="${72 + colW + 28 + colW / 2}" y="${top + (sq ? 335 : 400)}" text-anchor="middle" fill="${bLeads ? '#111311' : '#a3a89f'}" font-size="28" font-weight="700">${card.winRateB}% WIN RATE</text>

      <circle cx="${width / 2}" cy="${top + cardH / 2}" r="42" fill="#111311" stroke="#2c302c" stroke-width="3" />
      <text x="${width / 2}" y="${top + cardH / 2 + 10}" text-anchor="middle" fill="#cff26b" font-size="28" font-weight="900">VS</text>

      <text x="72" y="${height - 130}" fill="#a3a89f" font-size="28" font-weight="700">${card.total} ${card.total === 1 ? 'MATCH' : 'MATCHES'} PLAYED${card.groupName ? ` · ${esc(cut(card.groupName, 22).toUpperCase())}` : ''}</text>
    `
  }

  if (card.kind === 'season_champion') {
    const top = sq ? 240 : 300
    return `
      <rect x="72" y="${top}" width="${width - 144}" height="${sq ? 500 : 640}" rx="36" fill="#cff26b" />
      <text x="120" y="${top + 84}" fill="#111311" font-size="26" font-weight="800" letter-spacing="2">${esc(cut(card.groupName, 28).toUpperCase())}</text>
      <text x="120" y="${top + 132}" fill="#111311" opacity="0.72" font-size="28" font-weight="700">${esc(card.seasonName)} · #1 FINAL STANDING</text>
      <text x="120" y="${top + (sq ? 285 : 350)}" fill="#111311" font-size="${sq ? 76 : 92}" font-weight="900">${esc(cut(card.championName, 18))}</text>
      <text x="120" y="${top + (sq ? 380 : 465)}" fill="#111311" font-size="36" font-weight="800">PickleRank ${card.rating}</text>
      <text x="120" y="${top + (sq ? 435 : 525)}" fill="#111311" opacity="0.78" font-size="30" font-weight="700">${card.wins}W – ${card.losses}L</text>
    `
  }

  if (card.kind === 'best_duo') {
    const top = sq ? 240 : 300
    return `
      <rect x="72" y="${top}" width="${width - 144}" height="${sq ? 500 : 640}" rx="36" fill="#1b1e1b" stroke="#2c302c" stroke-width="2" />
      <text x="120" y="${top + 82}" fill="#cff26b" font-size="24" font-weight="800" letter-spacing="2">${card.groupName ? esc(cut(card.groupName, 26).toUpperCase()) : 'DOUBLES PARTNERSHIP'}</text>
      <text x="120" y="${top + (sq ? 190 : 230)}" fill="#f4f1e8" font-size="60" font-weight="900">${esc(cut(card.playerA, 18))}</text>
      <text x="120" y="${top + (sq ? 265 : 315)}" fill="#cff26b" font-size="44" font-weight="900">&amp; ${esc(cut(card.playerB, 18))}</text>
      <text x="120" y="${top + (sq ? 395 : 475)}" fill="#f4f1e8" font-size="72" font-weight="900">${card.winRate}%</text>
      <text x="330" y="${top + (sq ? 395 : 475)}" fill="#a3a89f" font-size="34" font-weight="700">${card.wins}–${card.losses} · ${card.games} GAMES</text>
    `
  }

  if (card.kind === 'player_profile') {
    const top = sq ? 210 : 250
    const panelH = sq ? 640 : 860
    const accent = card.auraTier ? AURA_HEX[card.auraTier] : '#cff26b'
    const meta = card.rank ? `#${card.rank} OVERALL · PICKLERANK` : 'PICKLERANK'
    const kudosLine = card.topKudos.length
      ? card.topKudos.map((k) => `${esc(cut(k.label, 14))} ×${k.count}`).join('  ·  ')
      : ''
    return `
      <rect x="72" y="${top}" width="${width - 144}" height="${panelH}" rx="40" fill="#1b1e1b" stroke="${accent}" stroke-width="3.5" />
      <circle cx="176" cy="${top + 114}" r="64" fill="#232723" stroke="${accent}" stroke-width="4" />
      <text x="176" y="${top + 136}" text-anchor="middle" font-size="64">${esc(card.avatar)}</text>
      <text x="272" y="${top + 104}" fill="#f4f1e8" font-size="56" font-weight="900">${esc(cut(card.playerName, 16))}</text>
      <text x="272" y="${top + 150}" fill="${accent}" font-size="26" font-weight="800" letter-spacing="1.5">${esc(card.auraLabel ? `LVL ${card.level} · ${card.auraLabel.toUpperCase()}` : `LVL ${card.level}`)}${card.titles > 0 ? ` · ${card.titles} ${card.titles === 1 ? 'TITLE' : 'TITLES'}` : ''}</text>

      <text x="120" y="${top + (sq ? 255 : 295)}" fill="#a3a89f" font-size="24" font-weight="800" letter-spacing="2">${meta}</text>
      <text x="120" y="${top + (sq ? 385 : 445)}" fill="#f4f1e8" font-size="${sq ? 140 : 168}" font-weight="900">${card.rating}</text>

      <rect x="120" y="${top + (sq ? 445 : 535)}" width="${(width - 240 - 24) / 2}" height="128" rx="24" fill="#141714" />
      <text x="152" y="${top + (sq ? 492 : 582)}" fill="#a3a89f" font-size="22" font-weight="700" letter-spacing="1.5">RECORD</text>
      <text x="152" y="${top + (sq ? 546 : 636)}" fill="#f4f1e8" font-size="44" font-weight="900">${card.wins}–${card.losses}</text>

      <rect x="${120 + (width - 240 - 24) / 2 + 24}" y="${top + (sq ? 445 : 535)}" width="${(width - 240 - 24) / 2}" height="128" rx="24" fill="#141714" />
      <text x="${152 + (width - 240 - 24) / 2 + 24}" y="${top + (sq ? 492 : 582)}" fill="#a3a89f" font-size="22" font-weight="700" letter-spacing="1.5">WIN RATE</text>
      <text x="${152 + (width - 240 - 24) / 2 + 24}" y="${top + (sq ? 546 : 636)}" fill="${accent}" font-size="44" font-weight="900">${card.winRate !== null ? `${card.winRate}%` : '—'}</text>

      ${kudosLine ? `<text x="120" y="${top + (sq ? 614 : 736)}" fill="#a3a89f" font-size="22" font-weight="800" letter-spacing="1.5">TOP KUDOS</text>
      <text x="120" y="${top + (sq ? 614 : 788)}" fill="#f4f1e8" font-size="28" font-weight="700">${sq ? '' : kudosLine}</text>` : ''}
    `
  }

  // achievement
  const top = cy - (sq ? 240 : 300)
  return `
    <rect x="72" y="${top}" width="${width - 144}" height="${sq ? 480 : 600}" rx="36" fill="#1b1e1b" stroke="#cff26b" stroke-width="3" />
    <text x="120" y="${top + 88}" fill="#cff26b" font-size="24" font-weight="800" letter-spacing="2">BADGE UNLOCKED · ${esc(cut(card.playerName, 22).toUpperCase())}</text>
    <text x="120" y="${top + (sq ? 215 : 265)}" fill="#f4f1e8" font-size="${sq ? 72 : 84}" font-weight="900">${esc(cut(card.title, 20))}</text>
    <text x="120" y="${top + (sq ? 290 : 350)}" fill="#a3a89f" font-size="32" font-weight="600">${esc(cut(card.description, 44))}</text>
    <text x="120" y="${top + (sq ? 410 : 510)}" fill="#cff26b" font-size="26" font-weight="700">Earned ${esc(formatDay(card.earnedAt))}</text>
  `
}

const AURA_HEX: Record<BadgeRarity, string> = {
  common: '#4ade80',
  rare: '#38bdf8',
  epic: '#c084fc',
  mythic: '#facc15',
}

function renderFxMotif(fx: ParticleFxId, accent: string, secondary: string, width: number, height: number): string {
  switch (fx) {
    case 'neon-court':
      return `<g opacity="0.34" stroke="#cff26b" stroke-width="2" fill="none">
        <line x1="${width * 0.68}" y1="160" x2="${width * 0.42}" y2="${height - 100}" />
        <line x1="${width * 0.8}" y1="160" x2="${width * 0.72}" y2="${height - 100}" />
        <line x1="${width * 0.92}" y1="160" x2="${width}" y2="${height - 100}" />
        <line x1="${width * 0.45}" y1="${height * 0.46}" x2="${width}" y2="${height * 0.46}" stroke-width="3" />
      </g>`
    case 'champions-arrival':
    case 'stadium-spotlight':
      return `<g opacity="0.22">
        <polygon points="${width * 0.72},0 ${width * 0.76},0 ${width * 0.96},${height} ${width * 0.56},${height}" fill="${accent}" />
        <polygon points="${width * 0.88},0 ${width * 0.92},0 ${width},${height * 0.8} ${width * 0.74},${height}" fill="${secondary}" />
      </g>`
    case 'rally-velocity':
    case 'court-sparks':
      return `<g opacity="0.55" fill="none" stroke="#cff26b" stroke-width="3" stroke-linecap="round">
        <path d="M${width * 0.52} ${height * 0.34} Q${width * 0.76} ${height * 0.16} ${width - 96} ${height * 0.28}" />
        <circle cx="${width - 96}" cy="${height * 0.28}" r="9" fill="#cff26b" stroke="none" />
      </g>`
    case 'emerald-prestige':
    case 'carbon-elite':
    case 'holo-signature':
      return `<g opacity="0.28" fill="none" stroke="${accent}" stroke-width="2">
        <polygon points="${width - 140},220 ${width - 96},246 ${width - 96},298 ${width - 140},324 ${width - 184},298 ${width - 184},246" />
        <polygon points="${width - 96},298 ${width - 52},324 ${width - 52},376 ${width - 96},402 ${width - 140},376 ${width - 140},324" />
      </g>`
    case 'bounce-theory':
      return `<g opacity="0.45" fill="none" stroke="#cff26b" stroke-width="2.5">
        <circle cx="${width - 148}" cy="285" r="24" />
        <circle cx="${width - 148}" cy="285" r="52" stroke-opacity="0.55" />
        <circle cx="${width - 148}" cy="285" r="10" fill="#cff26b" stroke="none" />
      </g>`
    default:
      return `<g opacity="0.55">
        <circle cx="${width - 130}" cy="220" r="6" fill="${accent}" />
        <circle cx="${width - 190}" cy="265" r="4" fill="${secondary}" />
        <path d="M${width - 110} 280 L${width - 104} 296 L${width - 88} 302 L${width - 104} 308 L${width - 110} 324 L${width - 116} 308 L${width - 132} 302 L${width - 116} 296 Z" fill="${accent}" />
        <circle cx="120" cy="${height - 155}" r="5" fill="${secondary}" />
      </g>`
  }
}

function renderCardVfxAccent(card: ShareCardPayload, width: number, height: number): string {
  if (card.kind === 'match') return ''
  const tier = card.auraTier
  const fx = card.fxId
  if (!tier && !fx) return ''
  const accent = tier ? AURA_HEX[tier] : '#cff26b'
  const secondary = tier === 'mythic' ? '#cff26b' : tier === 'epic' ? '#38bdf8' : '#2dd4bf'
  return `
  <defs>
    <radialGradient id="sc-aura-glow" cx="88%" cy="18%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.24" />
      <stop offset="55%" stop-color="${secondary}" stop-opacity="0.08" />
      <stop offset="100%" stop-color="${secondary}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#sc-aura-glow)" />
  <rect x="24" y="24" width="${width - 48}" height="${height - 48}" rx="42" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="3" />
  ${fx ? renderFxMotif(fx, accent, secondary, width, height) : ''}
  `
}

export function renderShareCardSvg(card: ShareCardPayload, size: ShareCardSize = 'portrait'): string {
  const { width, height } = SHARE_CARD_DIMENSIONS[size]
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="font-family:${FONT}">
  <rect width="${width}" height="${height}" fill="#111311" />
  ${renderCardVfxAccent(card, width, height)}
  <line x1="72" y1="154" x2="${width - 72}" y2="154" stroke="#2c302c" stroke-width="2" />
  <circle cx="90" cy="100" r="14" fill="#cff26b" />
  <text x="120" y="112" fill="#f4f1e8" font-size="38" font-weight="900" letter-spacing="3">PICKLE</text>
  <rect x="${width - 332}" y="74" width="260" height="46" rx="23" fill="#232723" />
  <text x="${width - 202}" y="104" text-anchor="middle" fill="#cff26b" font-size="20" font-weight="800" letter-spacing="2">${tagLabel(card.kind)}</text>
  ${renderBody(card, width, height)}
  <line x1="72" y1="${height - 86}" x2="${width - 72}" y2="${height - 86}" stroke="#2c302c" stroke-width="2" />
  <text x="72" y="${height - 44}" fill="#a3a89f" font-size="22" font-weight="700" letter-spacing="1">PLAY. COMPETE. IMPROVE.</text>
  <text x="${width - 72}" y="${height - 44}" text-anchor="end" fill="#a3a89f" font-size="22" font-weight="700">pickle-hq.vercel.app</text>
</svg>`
}
