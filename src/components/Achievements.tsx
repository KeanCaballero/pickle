import { Activity, Flame, Handshake, Medal, Share2, Shield, Trophy, Users, Zap, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { usePlayerGames } from '../app/analyticsHooks'
import { achievements, type AchievementMatch, type Badge } from '../domain/achievements'
import { buildAchievementCard, type ShareCardPayload } from '../domain/shareCard'
import type { TeamId } from '../domain/types'
import type { HistoryItem } from '../sync/overall'
import { Button, IconButton } from '../ui'
import { ShareCardSheet } from './ShareCardSheet'
import { Sheet } from './Sheet'

const ICONS: Record<string, LucideIcon> = {
  'first-win': Trophy,
  'games-10': Activity,
  'games-50': Activity,
  'games-100': Activity,
  'wins-10': Medal,
  'wins-50': Medal,
  'streak-5': Flame,
  shutout: Shield,
  'nail-biter': Zap,
  'partner-5': Handshake,
  mixer: Users,
}
const TILES = 4

export const toAchievementMatch = (it: HistoryItem): AchievementMatch => ({
  id: it.match.id,
  finished_at: it.match.finished_at ?? '',
  winner: it.match.winner as TeamId | null,
  score_a: it.match.score_a,
  score_b: it.match.score_b,
  teams: {
    A: it.roster.filter((r) => r.team === 'A').map((r) => r.player_id),
    B: it.roster.filter((r) => r.team === 'B').map((r) => r.player_id),
  },
})

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** Achievements (M11): earned badges, newest first, and "See all" with progress. */
export function Achievements({ playerId, playerName }: { playerId: string; playerName?: string }) {
  const data = usePlayerGames(playerId)
  const [open, setOpen] = useState(false)
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null)
  if (!data) return null
  const who = playerName ?? data.items.flatMap((it) => it.roster).find((r) => r.player_id === playerId)?.display_name ?? 'Player'

  const badges = achievements(data.items.map(toAchievementMatch), playerId)
  const earned = badges.filter((b) => b.earnedAt).sort((a, b) => b.earnedAt!.localeCompare(a.earnedAt!))
  const shown = earned.length ? earned.slice(0, TILES) : badges.slice(0, TILES)

  return (
    <section className="mt-6" aria-labelledby="achievements-title">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="achievements-title" className="text-[0.9375rem] font-semibold">Achievements</h2>
        <span className="flex-1 text-[0.9375rem] text-muted">{earned.length} of {badges.length}</span>
        <Button variant="quiet" size="md" onClick={() => setOpen(true)}>See all</Button>
      </div>
      <ul aria-label="Badges" className="grid grid-cols-4 gap-2">
        {shown.map((b) => <Tile key={b.id} badge={b} />)}
      </ul>
      {!data.complete && <p className="mt-2 text-[0.8125rem] text-muted">Some games aren't loaded yet. Connect to see every badge.</p>}

      <Sheet open={open} onClose={() => setOpen(false)} title="Achievements">
        <ul className="flex flex-col gap-2">
          {badges.map((b) => {
            const Icon = ICONS[b.id] ?? Trophy
            return (
              <li key={b.id} className="flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-3 py-2">
                <Icon className={`size-6 shrink-0 ${b.earnedAt ? 'text-accent' : 'text-muted'}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{b.title}</p>
                  <p className="text-[0.8125rem] text-muted">{b.description}</p>
                </div>
                <span className="numeric shrink-0 text-[0.8125rem] font-semibold text-muted">
                  {b.earnedAt ? `Earned ${day(b.earnedAt)}` : `${b.progress}/${b.goal}`}
                </span>
                {b.earnedAt && (
                  <IconButton
                    icon={Share2}
                    label={`Share ${b.title} badge`}
                    onClick={() =>
                      setShareCard(
                        buildAchievementCard({
                          playerName: who,
                          title: b.title,
                          description: b.description,
                          earnedAt: b.earnedAt,
                        }),
                      )
                    }
                  />
                )}
              </li>
            )
          })}
        </ul>
      </Sheet>
      <ShareCardSheet card={shareCard} onClose={() => setShareCard(null)} />
    </section>
  )
}

function Tile({ badge: b }: { badge: Badge }) {
  const Icon = ICONS[b.id] ?? Trophy
  return (
    <li className={`flex aspect-square flex-col items-center justify-center gap-1.5 rounded-[1.375rem] p-1.5 text-center text-[0.75rem] leading-tight font-semibold ${
      b.earnedAt ? 'bg-surface shadow-[var(--pk-shadow)]' : 'border border-dashed border-line text-muted'}`}>
      <Icon className={`size-6 ${b.earnedAt ? 'text-accent' : ''}`} aria-hidden />
      {b.title}
      {!b.earnedAt && <span className="sr-only">, not earned yet</span>}
    </li>
  )
}
