// M7 turn alerts: who gets which alert when a Roulette board changes.
// Pure (no Deno, no IO) so the app's unit tests cover it.
// Design: docs/superpowers/specs/2026-12-05-m7-alerts-design.md

export type AlertKind = 'court' | 'next' | 'session' | 'organizer' | 'reminder' | 'games' | 'in' | 'kudos'

interface Teams { A: string[]; B: string[] }
export interface BoardState {
  session: {
    format: 'singles' | 'doubles'
    courts: { teams: Teams | null; matchId: string | null }[]
    queue: string[]
  }
}

export interface BoardEvent {
  kind: 'opened' | 'changed'
  sessionId: string
  groupId: string
  oldState: BoardState | null
  newState: BoardState
  oldOrganizer: string | null
  newOrganizer: string
  /** Whose tap made the change (they get no alert for it). */
  actor: string | null
}

export interface Alert {
  playerId: string
  kind: AlertKind
  title: string
  body: string
  url: string
  /** Same tag replaces the earlier alert of that kind for this board. */
  tag: string
}

export interface AlertContext {
  groupName: string
  nameOf: (playerId: string) => string
  /** Group members (for "Session started"). */
  members: readonly string[]
  /** Players already told "You're up next" and who haven't played since. */
  nextSent: ReadonlySet<string>
}

const courtSize = (f: 'singles' | 'doubles') => (f === 'doubles' ? 4 : 2)
const playersOf = (t: Teams | null) => (t ? [...t.A, ...t.B] : [])
const onBoard = (s: BoardState) => new Set([...s.session.courts.flatMap((c) => playersOf(c.teams)), ...s.session.queue])

export function computeAlerts(e: BoardEvent, ctx: AlertContext): { alerts: Alert[]; nextSent: Set<string> } {
  const alerts: Alert[] = []
  const url = `/matches/new?group=${e.groupId}`
  const add = (playerId: string, kind: AlertKind, title: string, body: string) => {
    if (playerId !== e.actor) alerts.push({ playerId, kind, title, body, url, tag: `${kind}-${e.sessionId}` })
  }
  const names = (ids: string[]) => ids.map(ctx.nameOf).join(' and ')
  const s = e.newState.session

  if (e.kind === 'opened') {
    const there = onBoard(e.newState)
    for (const id of ctx.members) {
      if (!there.has(id)) add(id, 'session', 'Session started', `${ctx.nameOf(e.newOrganizer)} opened a board for ${ctx.groupName}.`)
    }
  }

  s.courts.forEach((c, i) => {
    if (!c.teams || c.matchId) return
    const before = playersOf(e.oldState?.session.courts[i]?.teams ?? null)
    for (const side of ['A', 'B'] as const) {
      const mine = c.teams[side]
      const theirs = c.teams[side === 'A' ? 'B' : 'A']
      for (const id of mine) {
        if (before.includes(id)) continue
        const partners = mine.filter((x) => x !== id)
        const you = partners.length ? `you and ${names(partners)}` : 'you'
        add(id, 'court', `Head to Court ${i + 1}`, `Court ${i + 1}: ${you} vs ${names(theirs)}`)
      }
    }
  })

  const nextSent = new Set(ctx.nextSent)
  for (const c of s.courts) for (const id of playersOf(c.teams)) nextSent.delete(id)
  for (const id of s.queue.slice(0, courtSize(s.format))) {
    if (nextSent.has(id)) continue
    nextSent.add(id)
    add(id, 'next', "You're up next", `${ctx.groupName}: you're up next on the board.`)
  }

  if (e.oldOrganizer && e.oldOrganizer !== e.newOrganizer) {
    add(e.newOrganizer, 'organizer', "You're the organizer now", `${ctx.groupName}: you run the board now.`)
  }
  return { alerts, nextSent }
}

// --- tournaments (M8) ------------------------------------------------------------

/** The parts of a tournament's state the alerts read (domain/tournament.ts). */
export interface TournamentAlertState {
  name: string
  teams: { id: string; players: string[] }[]
  solo: string[]
  called: Record<string, { matchId: string; court: number; a: string; b: string }>
}

export interface TournamentEvent {
  kind: 'tournament' | 'reminder'
  tournamentId: string
  oldState: TournamentAlertState | null
  newState: TournamentAlertState
  actor: string | null
}

/** "Head to Court N" for games newly called to a court; the 30-minute reminder for everyone signed up. */
export function computeTournamentAlerts(e: TournamentEvent, ctx: { nameOf: (playerId: string) => string }): Alert[] {
  const t = e.newState
  const url = `/tournaments/${e.tournamentId}`
  const alerts: Alert[] = []
  const add = (playerId: string, kind: AlertKind, title: string, body: string) => {
    if (playerId !== e.actor) alerts.push({ playerId, kind, title, body, url, tag: `${kind}-${e.tournamentId}` })
  }
  if (e.kind === 'reminder') {
    for (const id of [...t.teams.flatMap((x) => x.players), ...t.solo]) add(id, 'reminder', 'Starts in 30 minutes', `${t.name} starts soon. Head to the courts.`)
    return alerts
  }
  const players = new Map(t.teams.map((x) => [x.id, x.players]))
  const names = (ids: string[]) => ids.map(ctx.nameOf).join(' and ')
  for (const [fid, g] of Object.entries(t.called)) {
    const before = e.oldState?.called[fid]
    if (before && before.matchId === g.matchId && before.court === g.court) continue
    for (const [mine, theirs] of [[g.a, g.b], [g.b, g.a]] as const) {
      const us = players.get(mine) ?? []
      const them = players.get(theirs) ?? []
      for (const id of us) {
        const partners = us.filter((x) => x !== id)
        const you = partners.length ? `you and ${names(partners)}` : 'you'
        add(id, 'court', `Head to Court ${g.court}`, `${t.name} · Court ${g.court}: ${you} vs ${names(them)}`)
      }
    }
  }
  return alerts
}

// --- games (M10) -----------------------------------------------------------------

/** What the m10_games migration stores in push_events.new_state (kind 'game'). */
export interface GameAlertState {
  event: 'posted' | 'cancelled' | 'in' | 'reminder'
  /** Who to tell (worked out in SQL). */
  players: string[]
  startsAt: string
  /** The poster's time zone, so "Sun 7:00 pm" is their local time. */
  tz: string
  place: string
  groupName: string
}

function format(startsAt: string, tz: string, opts: Intl.DateTimeFormatOptions): string {
  const d = new Date(startsAt)
  let out: string
  try {
    out = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: tz }).format(d)
  } catch {
    out = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(d)
  }
  return out.replace(/[\u202f\u00a0]/g, ' ').replace(/ AM$/, ' am').replace(/ PM$/, ' pm')
}

/** "Sun 7:00 pm" in the game's time zone. */
export function gameWhen(startsAt: string, tz: string): string {
  return format(startsAt, tz, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).replace(',', '')
}

const gameTime = (startsAt: string, tz: string) => format(startsAt, tz, { hour: 'numeric', minute: '2-digit' })

/** New game, the 1-hour reminder, "You're in" and "Game cancelled". The actor gets nothing. */
export function computeGameAlerts(gameId: string, s: GameAlertState, actor: string | null): Alert[] {
  const when = gameWhen(s.startsAt, s.tz)
  const text: Record<GameAlertState['event'], { kind: AlertKind; title: string; body: string }> = {
    posted: { kind: 'games', title: `New game: ${when}`, body: `${s.groupName} at ${s.place}. Are you in?` },
    reminder: { kind: 'reminder', title: 'Starts in 1 hour', body: `${s.place} at ${gameTime(s.startsAt, s.tz)}. See you on court.` },
    in: { kind: 'in', title: "You're in", body: `A spot opened for ${when} at ${s.place}.` },
    cancelled: { kind: 'games', title: 'Game cancelled', body: `${s.groupName}: ${when} at ${s.place} is off.` },
  }
  const t = text[s.event]
  if (!t) return []
  return s.players
    .filter((id) => id !== actor)
    .map((playerId) => ({ playerId, ...t, url: `/games/${gameId}`, tag: `game-${s.event}-${gameId}` }))
}

// --- kudos (M21D) ----------------------------------------------------------------

/** What the m21_kudos_push migration stores in push_events.new_state (kind 'kudos'). */
export interface KudosAlertState {
  matchId: string
  fromId: string
  toId: string
  tagId: string
}

function formatKudosTag(tagId: string): string {
  if (tagId.toLowerCase() === 'atp') return 'ATP'
  return tagId
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

/** One kudos alert for the recipient, collapsed per match + sender so multiple tags don't spam. */
export function computeKudosAlerts(
  s: KudosAlertState,
  ctx: { nameOf: (playerId: string) => string; tagLabelOf?: (tagId: string) => string },
): Alert[] {
  if (!s.toId || s.fromId === s.toId) return []
  const fromName = ctx.nameOf(s.fromId)
  const label = ctx.tagLabelOf ? ctx.tagLabelOf(s.tagId) : formatKudosTag(s.tagId)
  return [
    {
      playerId: s.toId,
      kind: 'kudos',
      title: 'New kudos',
      body: `${fromName} gave you ${label} kudos.`,
      url: '/inbox',
      tag: `kudos-${s.matchId}-${s.fromId}`,
    },
  ]
}
