import { Bell, CalendarPlus, CalendarX, Check, CheckCheck, Heart, Medal, Play, Trophy, X, Zap, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMyGroups } from '../app/groups'
import { usePlayersById } from '../app/hooks'
import { useInbox } from '../app/inbox'
import { gameWhenLocal } from '../components/GameBits'
import { filterInbox, type InboxFilter, type InboxItem } from '../domain/inbox'
import { Button, EmptyState, IconButton, PageHeader, Segmented } from '../ui'

const ICONS: Record<InboxItem['kind'], LucideIcon> = {
  live_match: Play,
  tournament_call: Trophy,
  game_invite: CalendarPlus,
  game_cancelled: CalendarX,
  badge_earned: Zap,
  match_result: Medal,
  tournament_win: Trophy,
  kudos_received: Heart,
}

/** In-app inbox (M16): personal actionable items, read/unread state, and dismiss. */
export function InboxPage() {
  const { items, unread, markRead, markAllRead, dismiss } = useInbox()
  const [filter, setFilter] = useState<InboxFilter>('all')
  const players = usePlayersById()
  const groups = useMyGroups()

  const name = (id: string) => players.get(id)?.display_name ?? 'Someone'
  const names = (ids: string[]) => ids.map(name).join(' & ')
  const groupName = (id: string | null) => groups?.find((g) => g.id === id)?.name ?? 'your group'

  const describe = (item: InboxItem): { title: string; detail: string; to: string } => {
    switch (item.kind) {
      case 'live_match':
        return {
          title: item.isScorer ? 'You are scoring a live match' : 'Your match is live now',
          detail: `${groupName(item.groupId)} · ${item.paused ? 'Paused' : 'In progress'}`,
          to: item.isScorer ? `/matches/${item.matchId}/score` : `/matches/${item.matchId}`,
        }
      case 'tournament_call':
        return {
          title: `Court ${item.court} — ${item.tournamentName}`,
          detail: `${groupName(item.groupId)} · Your match is called`,
          to: `/tournaments/${item.tournamentId}`,
        }
      case 'game_invite':
        return {
          title: `${name(item.hostId)} invited you to a game`,
          detail: `${gameWhenLocal(item.startsAt)} · ${item.place}`,
          to: `/games/${item.gameId}`,
        }
      case 'game_cancelled':
        return {
          title: 'Game cancelled',
          detail: `${gameWhenLocal(item.startsAt)} · ${item.place}`,
          to: `/games/${item.gameId}`,
        }
      case 'badge_earned':
        return {
          title: `Badge unlocked: ${item.title}`,
          detail: 'View on your profile',
          to: '/me',
        }
      case 'match_result':
        return {
          title: `${names(item.winners)} beat ${names(item.losers)} ${item.score[0]}–${item.score[1]}`,
          detail: groupName(item.groupId),
          to: `/matches/${item.matchId}`,
        }
      case 'tournament_win':
        return {
          title: `You won ${item.name}`,
          detail: groupName(item.groupId),
          to: `/tournaments/${item.tournamentId}`,
        }
      case 'kudos_received':
        return {
          title: `${name(item.fromId)} gave you kudos`,
          detail: item.tags.join(' · '),
          to: '/me',
        }
    }
  }

  const loaded = items !== undefined
  const shown = items ? filterInbox(items, filter) : []

  return (
    <div>
      <PageHeader
        title="Inbox"
        back={{ to: '/activity', label: 'Activity' }}
        action={
          unread > 0 && (
            <Button variant="quiet" size="md" icon={CheckCheck} onClick={markAllRead}>
              Mark all read
            </Button>
          )
        }
      />

      <Segmented<InboxFilter>
        label="Filter inbox"
        value={filter}
        onChange={setFilter}
        options={[
          ['all', 'All'],
          ['unread', unread > 0 ? `Unread (${unread})` : 'Unread'],
        ]}
      />

      <div aria-label="Inbox items" aria-busy={!loaded} className="mt-4 pb-8">
        <div key={filter} className="pk-stage-item">
          {loaded && shown.length === 0 ? (
            <EmptyState
              icon={Bell}
              title={
                filter === 'unread'
                  ? 'You are all caught up.'
                  : 'Game invites, live court calls, and your recent results appear here.'
              }
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {shown.map((item) => {
                const Icon = ICONS[item.kind]
                const info = describe(item)
                return (
                  <li
                    key={item.id}
                    className={`pk-card-hover flex items-center gap-3 rounded-[1.25rem] border px-4 py-3 ${
                      item.read ? 'border-line bg-surface' : 'border-accent/40 bg-surface shadow-[var(--pk-shadow)]'
                    }`}
                  >
                    <Link
                      to={info.to}
                      viewTransition
                      onClick={() => markRead(item.id)}
                      className="pressable flex min-w-0 flex-1 items-center gap-3"
                    >
                      <span
                        className={`relative grid size-10 shrink-0 place-items-center rounded-full ${
                          item.actionable ? 'bg-ball text-ink' : 'bg-raised text-muted'
                        }`}
                      >
                        <Icon className="size-5" aria-hidden />
                        {!item.read && (
                          <span
                            aria-label="Unread"
                            className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-live ring-2 ring-surface"
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{info.title}</span>
                        <span className="mt-0.5 block truncate text-[0.8125rem] text-muted">{info.detail}</span>
                      </span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1">
                      {!item.read && (
                        <IconButton icon={Check} label={`Mark ${info.title} read`} onClick={() => markRead(item.id)} />
                      )}
                      <IconButton icon={X} label={`Dismiss ${info.title}`} onClick={() => dismiss(item.id)} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
