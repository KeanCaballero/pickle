import { Bell, CalendarPlus, CalendarX, Medal, Trophy, UserPlus, Zap, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useActivity, useSeen } from '../app/activity'
import { useMyGroups } from '../app/groups'
import { usePlayersById } from '../app/hooks'
import { useInbox } from '../app/inbox'
import { usePlayersFxMap } from '../app/particleFx'
import { useSession } from '../app/session'
import { gameWhenLocal } from '../components/GameBits'
import type { ActivityItem } from '../domain/activity'
import { Button, EmptyState, PageHeader, Segmented } from '../ui'

type View = 'all' | 'mine'

const ICONS: Record<ActivityItem['kind'], LucideIcon> = {
  result: Medal, game: CalendarPlus, cancelled: CalendarX, joined: UserPlus, champion: Trophy, badge: Zap,
}

function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso)
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((start(now) - start(d)) / 86_400_000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

function actorId(i: ActivityItem, me: string | null): string | undefined {
  switch (i.kind) {
    case 'result': return i.winners[0]
    case 'game': return i.hostId
    case 'joined': return i.playerId
    case 'champion': return i.champions[0]
    case 'badge': return me ?? undefined
    default: return undefined
  }
}

/** Activity (M12): what happened in your groups in the last 30 days. */
export function ActivityPage() {
  const items = useActivity()
  const { unread } = useInbox()
  const [, markSeen] = useSeen()
  const [view, setView] = useState<View>('all')
  const { playerId: me } = useSession()
  const players = usePlayersById()
  const groups = useMyGroups()
  const actorIds = [...new Set((items ?? []).map((i) => actorId(i, me)).filter((x): x is string => !!x))]
  const fxMap = usePlayersFxMap(actorIds)
  const name = (id: string) => players.get(id)?.display_name ?? 'Someone'
  const names = (ids: string[]) => ids.map(name).join(' & ')
  const groupName = (id: string | null) => groups?.find((g) => g.id === id)?.name ?? 'your group'

  const loaded = items !== undefined
  useEffect(() => {
    if (loaded) markSeen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  const text = (i: ActivityItem): { title: string; detail?: string; to?: string } => {
    switch (i.kind) {
      case 'result': return { title: `${names(i.winners)} beat ${names(i.losers)} ${i.score[0]}–${i.score[1]}`, detail: groupName(i.groupId), to: `/matches/${i.matchId}` }
      case 'game': return { title: `${name(i.hostId)} posted a game`, detail: `${gameWhenLocal(i.startsAt)} · ${i.place}`, to: `/games/${i.gameId}` }
      case 'cancelled': return { title: 'Game cancelled', detail: `${gameWhenLocal(i.startsAt)} · ${i.place}`, to: `/games/${i.gameId}` }
      case 'joined': return { title: `${name(i.playerId)} joined ${groupName(i.groupId)}` }
      case 'champion': return { title: `${names(i.champions)} won ${i.name}`, detail: groupName(i.groupId), to: `/tournaments/${i.tournamentId}` }
      case 'badge': return { title: `You earned ${i.title}`, to: '/me' }
    }
  }

  const shown = items?.filter((i) => view === 'all' || i.forYou)
  const days: [string, ActivityItem[]][] = []
  for (const i of shown ?? []) {
    const label = dayLabel(i.at)
    const last = days.at(-1)
    if (last?.[0] === label) last[1].push(i)
    else days.push([label, [i]])
  }

  return (
    <div>
      <PageHeader
        title="Activity"
        back={{ to: '/home', label: 'Home' }}
        action={
          <Button variant="quiet" size="md" icon={Bell} to="/inbox">
            {unread > 0 ? `Inbox (${unread})` : 'Inbox'}
          </Button>
        }
      />
      <Segmented label="Show" value={view} onChange={setView} options={[['all', 'All'], ['mine', 'For you']]} />
      <div role="feed" aria-label="Activity" aria-busy={!loaded} className="mt-4 pb-8">
        <div key={view} className="pk-stage-item">
          {loaded && days.length === 0 && (
            <EmptyState icon={CalendarPlus}
              title={view === 'all' ? 'Results, new games and new members from the last 30 days show here.' : 'Your results, games waiting for your answer and your badges show here.'} />
          )}
          {days.map(([label, list]) => (
            <section key={label} aria-labelledby={`day-${label}`} className="mb-5">
              <h2 id={`day-${label}`} className="mb-2 text-[0.8125rem] font-semibold text-muted">{label}</h2>
              <div className="overflow-hidden rounded-[1.25rem] border border-line bg-surface">
                {list.map((i) => {
                  const t = text(i)
                  const Icon = ICONS[i.kind]
                  const aid = actorId(i, me)
                  const ring = aid ? fxMap.get(aid) : undefined
                  const body = (
                    <>
                      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${i.forYou ? 'bg-accent/15 text-accent' : 'bg-raised text-muted'} ${ring ? `pk-ring-${ring}` : ''}`}>
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{t.title}</span>
                        <span className="mt-0.5 block text-[0.8125rem] text-muted">{[t.detail, clock(i.at)].filter(Boolean).join(' · ')}</span>
                      </span>
                    </>
                  )
                  const cls = 'flex items-center gap-3 px-4 py-3'
                  return (
                    <article key={i.id} className="border-b border-line last:border-b-0">
                      {t.to ? <Link to={t.to} viewTransition className={`pk-row-interactive ${cls} hover:bg-raised`}>{body}</Link> : <div className={cls}>{body}</div>}
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
