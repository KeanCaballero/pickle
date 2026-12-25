import { useLiveQuery } from 'dexie-react-hooks'
import {
  Activity,
  Bell,
  ChevronRight,
  History,
  Inbox,
  ListOrdered,
  Moon,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useInbox } from '../../app/inbox'
import { useMobileNav } from '../../app/navContext'
import { useSession } from '../../app/session'
import { useTheme } from '../../app/theme'
import { db } from '../../db/schema'
import { Avatar } from '../Avatar'

type Scope = 'all' | 'players' | 'groups' | 'games' | 'actions'

interface SearchItem {
  id: string
  kind: Exclude<Scope, 'all'>
  title: string
  subtitle: string
  keywords: string
  avatar?: string
  badge?: string
  onSelect: () => void
}

/**
 * Feature 2 — Search by your thumb:
 * Bottom-anchored quick search overlay so the search input, clear button, and close control
 * stay inside the lower thumb zone while live results stack above.
 */
export function ThumbSearchSheet() {
  const { surface } = useMobileNav()
  if (surface !== 'search') return null
  return <ThumbSearchSheetContent />
}

function ThumbSearchSheetContent() {
  const { instantSearch, closeOverlay } = useMobileNav()
  const navigate = useNavigate()
  const { playerId } = useSession()
  const { unread } = useInbox()
  const theme = useTheme()

  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<Scope>('all')
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  // Reset search state and focus thumb input when opening.
  useEffect(() => {
    const id = window.requestAnimationFrame(() => inputRef.current?.focus())
    return () => window.cancelAnimationFrame(id)
  }, [])

  // Query local Dexie store reactively only while open so closed state costs zero work.
  const data = useLiveQuery(
    async () => {
      const [players, groups, members, matches, roster] = await Promise.all([
        db.players.toArray(),
        db.groups.toArray(),
        db.group_members.toArray(),
        db.matches.orderBy('created_at').reverse().limit(40).toArray(),
        db.match_players.toArray(),
      ])
      return { players, groups, members, matches, roster }
    },
    [],
    null,
  )

  const go = (to: string) => {
    closeOverlay()
    navigate(to)
  }

  const allItems = useMemo<SearchItem[]>(() => {
    const out: SearchItem[] = []

    const nextTheme = theme.resolved === 'dark' ? 'light' : 'dark'
    const quickActions: SearchItem[] = [
      {
        id: 'act-play',
        kind: 'actions',
        title: 'Court Roulette',
        subtitle: 'Spin courts and shuffle teams',
        keywords: 'play roulette start match spin courts',
        onSelect: () => go('/play'),
      },
      {
        id: 'act-pick',
        kind: 'actions',
        title: 'Pick teams manually',
        subtitle: 'Choose Team A and Team B by hand',
        keywords: 'pick teams manual match new game',
        onSelect: () => go('/play/pick'),
      },
      {
        id: 'act-inbox',
        kind: 'actions',
        title: 'Inbox',
        subtitle: unread > 0 ? `${unread} unread items waiting` : 'Invites, court calls, and kudos',
        keywords: 'inbox notifications unread kudos invites',
        badge: unread > 0 ? String(unread) : undefined,
        onSelect: () => go('/inbox'),
      },
      {
        id: 'act-activity',
        kind: 'actions',
        title: 'Activity feed',
        subtitle: 'Recent results and group updates',
        keywords: 'activity feed updates history recent',
        onSelect: () => go('/activity'),
      },
      {
        id: 'act-matches',
        kind: 'actions',
        title: 'Your games',
        subtitle: 'Search and filter match history',
        keywords: 'your games matches history filter',
        onSelect: () => go('/matches'),
      },
      {
        id: 'act-rankings',
        kind: 'actions',
        title: 'Rankings',
        subtitle: 'Overall and group PickleRank boards',
        keywords: 'rankings leaderboard picklerank elo',
        onSelect: () => go('/rankings'),
      },
      {
        id: 'act-alerts',
        kind: 'actions',
        title: 'Turn alerts',
        subtitle: 'Install app and court alert setup',
        keywords: 'alerts push notifications install pwa',
        onSelect: () => go('/alerts'),
      },
      {
        id: 'act-theme',
        kind: 'actions',
        title: nextTheme === 'light' ? 'Switch to Light theme' : 'Switch to Dark theme',
        subtitle: `Currently ${theme.resolved} mode`,
        keywords: 'theme dark light appearance mode color',
        onSelect: () => {
          theme.setPref(nextTheme)
          closeOverlay()
        },
      },
    ]

    if (data) {
      const playerMap = new Map(data.players.map((p) => [p.id, p]))
      const memberCounts = new Map<string, number>()
      const myGroupIds = new Set<string>()
      for (const m of data.members) {
        memberCounts.set(m.group_id, (memberCounts.get(m.group_id) ?? 0) + 1)
        if (m.player_id === playerId) myGroupIds.add(m.group_id)
      }

      // Groups first among data items for fast navigation.
      for (const g of data.groups) {
        if (!myGroupIds.has(g.id)) continue
        const count = memberCounts.get(g.id) ?? 0
        out.push({
          id: `grp-${g.id}`,
          kind: 'groups',
          title: g.name,
          subtitle: `${count} ${count === 1 ? 'member' : 'members'} · Group`,
          keywords: `${g.name} group club`,
          onSelect: () => go(`/groups/${g.id}`),
        })
      }

      // Players
      for (const p of [...data.players].sort((a, b) => a.display_name.localeCompare(b.display_name))) {
        const isMe = p.id === playerId
        out.push({
          id: `plr-${p.id}`,
          kind: 'players',
          title: p.display_name,
          subtitle: isMe ? 'Your profile' : 'Player profile',
          keywords: `${p.display_name} player ${isMe ? 'me self' : ''}`,
          avatar: p.avatar,
          badge: isMe ? 'You' : undefined,
          onSelect: () => go(isMe ? '/me' : `/players/${p.id}`),
        })
      }

      // Recent matches
      const rosterByMatch = new Map<string, { A: string[]; B: string[] }>()
      for (const r of data.roster) {
        const entry = rosterByMatch.get(r.match_id) ?? { A: [], B: [] }
        const name = playerMap.get(r.player_id)?.display_name
        if (name) entry[r.team].push(name)
        rosterByMatch.set(r.match_id, entry)
      }
      for (const m of data.matches) {
        const sides = rosterByMatch.get(m.id)
        if (!sides) continue
        const a = sides.A.join(' & ') || 'Team A'
        const b = sides.B.join(' & ') || 'Team B'
        const statusLabel = m.status === 'completed' ? `${m.score_a}–${m.score_b}` : m.status === 'paused' ? 'Paused' : 'Live'
        out.push({
          id: `mat-${m.id}`,
          kind: 'games',
          title: `${a} vs ${b}`,
          subtitle: [statusLabel, m.format === 'doubles' ? 'Doubles' : 'Singles', m.location].filter(Boolean).join(' · '),
          keywords: `${a} ${b} ${m.location ?? ''} ${m.format} ${statusLabel} match game`,
          badge: m.status !== 'completed' ? 'Live' : undefined,
          onSelect: () => go(m.status !== 'completed' && m.scorer_id === playerId ? `/matches/${m.id}/score` : `/matches/${m.id}`),
        })
      }
    }

    out.push(...quickActions)
    return out
  }, [data, playerId, unread, theme.resolved])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const scoped = scope === 'all' ? allItems : allItems.filter((it) => it.kind === scope)
    if (!q) {
      // Curated thumb-ready overview when query is blank: top actions + groups + players.
      if (scope !== 'all') return scoped.slice(0, 12)
      const actions = scoped.filter((i) => i.kind === 'actions').slice(0, 4)
      const groups = scoped.filter((i) => i.kind === 'groups').slice(0, 3)
      const players = scoped.filter((i) => i.kind === 'players').slice(0, 4)
      return [...groups, ...players, ...actions]
    }
    const tokens = q.split(/\s+/).filter(Boolean)
    return scoped
      .filter((it) => {
        const hay = `${it.title} ${it.subtitle} ${it.keywords}`.toLowerCase()
        return tokens.every((tok) => hay.includes(tok))
      })
      .slice(0, 20)
  }, [allItems, query, scope])

  useEffect(() => {
    setCursor(0)
  }, [query, scope])

  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setCursor((c) => (filtered.length ? (c + 1) % filtered.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setCursor((c) => (filtered.length ? (c - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter' && filtered[cursor]) {
      e.preventDefault()
      filtered[cursor]!.onSelect()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      closeOverlay()
    }
  }

  const iconFor = (item: SearchItem) => {
    if (item.avatar) return <Avatar avatar={item.avatar} size="sm" />
    if (item.kind === 'groups') return <Users className="size-4 text-accent" aria-hidden />
    if (item.kind === 'games') return <Trophy className="size-4 text-muted" aria-hidden />
    if (item.id === 'act-play') return <Shuffle className="size-4 text-accent" aria-hidden />
    if (item.id === 'act-pick') return <SlidersHorizontal className="size-4 text-muted" aria-hidden />
    if (item.id === 'act-inbox') return <Inbox className="size-4 text-accent" aria-hidden />
    if (item.id === 'act-activity') return <Activity className="size-4 text-muted" aria-hidden />
    if (item.id === 'act-matches') return <History className="size-4 text-muted" aria-hidden />
    if (item.id === 'act-rankings') return <ListOrdered className="size-4 text-muted" aria-hidden />
    if (item.id === 'act-alerts') return <Bell className="size-4 text-muted" aria-hidden />
    return theme.resolved === 'dark' ? <Sun className="size-4 text-accent" aria-hidden /> : <Moon className="size-4 text-accent" aria-hidden />
  }

  const scopes: [Scope, string][] = [
    ['all', 'All'],
    ['players', 'Players'],
    ['groups', 'Groups'],
    ['games', 'Games'],
    ['actions', 'Shortcuts'],
  ]

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col justify-end p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:items-center md:justify-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
      data-instant={instantSearch || undefined}
    >
      <div
        aria-hidden="true"
        onClick={closeOverlay}
        className={`pk-scrim fixed inset-0 bg-black/60 backdrop-blur-[3px] ${instantSearch ? '!transition-none' : ''}`}
      />

      <div
        className={`pk-search-sheet relative z-10 flex max-h-[80dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-[1.75rem] border border-line/85 bg-surface/96 shadow-[var(--pk-shadow-pill)] backdrop-blur-2xl ${
          instantSearch ? '!transition-none !transform-none !opacity-100' : ''
        }`}
      >
        {/* Top results viewport: scrollable above the thumb-anchored search bar */}
        <div className="flex items-center justify-between gap-2 border-b border-line/70 px-3 pt-3 pb-2.5">
          <div role="tablist" aria-label="Search filter" className="flex flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
            {scopes.map(([id, label]) => {
              const on = scope === id
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setScope(id)}
                  className={`pk-tab min-h-11 min-w-11 shrink-0 rounded-full px-3 text-xs font-semibold whitespace-nowrap ${
                    on ? 'bg-ball text-ink' : 'bg-raised text-muted hover:text-text'
                  }`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-2">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <Search className="size-6 text-muted" aria-hidden />
              <p className="text-[0.9375rem] font-semibold">No matches for "{query.trim()}"</p>
              <p className="text-[0.8125rem] text-muted">Try a player name, group, or action like Roulette.</p>
            </div>
          ) : (
            <ul ref={listRef} aria-label="Search results" className="flex flex-col gap-1">
              {filtered.map((item, idx) => {
                const active = idx === cursor
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setCursor(idx)}
                      onClick={item.onSelect}
                      className={`pk-row-interactive flex min-h-13 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ${
                        active ? 'bg-raised text-text' : 'hover:bg-raised/70'
                      }`}
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-page/70">
                        {iconFor(item)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.9375rem] font-semibold text-text">{item.title}</span>
                        <span className="block truncate text-xs text-muted">{item.subtitle}</span>
                      </span>
                      {item.badge && (
                        <span className="shrink-0 rounded-full bg-ball px-2.5 py-0.5 text-xs font-bold text-ink">
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight className="pk-row-chevron size-4 shrink-0 text-muted" aria-hidden />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Bottom thumb-zone search bar */}
        <div className="flex items-center gap-2 border-t border-line/80 bg-page/70 p-2.5">
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search className="pointer-events-none absolute left-3.5 size-5 text-accent" aria-hidden />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onInputKeyDown}
              placeholder="Search players, groups…"
              aria-label="Search players, groups, games"
              autoComplete="off"
              className={`min-h-12 w-full rounded-full border border-line bg-surface pl-10 text-base text-text placeholder:text-muted focus:border-accent focus:outline-none ${
                query.length > 0 ? 'pr-11' : 'pr-4'
              }`}
            />
            {query.length > 0 && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('')
                  inputRef.current?.focus()
                }}
                className="pressable absolute right-1 grid size-10 place-items-center rounded-full text-muted hover:bg-raised hover:text-text"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={closeOverlay}
            aria-label="Close search"
            className="pressable grid size-12 shrink-0 place-items-center rounded-full bg-raised text-text hover:bg-line"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  )
}
