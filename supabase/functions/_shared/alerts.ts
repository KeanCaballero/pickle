// M7 turn alerts: who gets which alert when a Roulette board changes.
// Pure (no Deno, no IO) so the app's unit tests cover it.
// Design: docs/superpowers/specs/2026-12-05-m7-alerts-design.md

export type AlertKind = 'court' | 'next' | 'session' | 'organizer'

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
