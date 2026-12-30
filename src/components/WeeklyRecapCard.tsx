import { Calendar, ChevronRight, Flame, Share2, Swords, Trophy, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PlayerRow } from '../db/schema'
import { buildPlayerProfileCard, type ShareCardPayload } from '../domain/shareCard'
import { buildWeeklyRecap, type WeeklyMatchInput } from '../domain/weeklyRecap'
import { Button } from '../ui'
import { LazyShareCardSheet } from './lazySheets'
import { Sheet } from './Sheet'

/**
 * Compact Weekly Player Recap Card on /home (M29).
 * Shows 7-day W–L, PickleRank net delta, and games completed inline, with a
 * 1-tap Details sheet for Best partner, Top rivalry, and New badges + Share Card.
 */
export function WeeklyRecapCard({
  player,
  rating,
  rank,
  matches,
  players,
}: {
  player: PlayerRow
  rating: number
  rank: number | null
  matches: readonly WeeklyMatchInput[]
  players: Map<string, PlayerRow>
}) {
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null)
  const recap = useMemo(
    () => buildWeeklyRecap({ playerId: player.id, matches }),
    [player.id, matches],
  )

  if (recap.matchesPlayed === 0) return null

  const nameOf = (id: string) => players.get(id)?.display_name ?? 'Player'
  const deltaText = recap.ratingDelta > 0 ? `+${recap.ratingDelta}` : `${recap.ratingDelta}`
  const deltaTone = recap.ratingDelta > 0 ? 'text-win' : recap.ratingDelta < 0 ? 'text-fault' : 'text-muted'

  const openShare = () =>
    setShareCard(
      buildPlayerProfileCard({
        playerName: player.display_name,
        avatar: player.avatar,
        rating,
        rank,
        wins: recap.wins,
        losses: recap.losses,
        level: 1,
        auraLabel: `Weekly ${deltaText} PR`,
        titles: 0,
        topKudos: [],
      }),
    )

  return (
    <section
      aria-labelledby="weekly-recap-title"
      className="mt-5 rounded-[var(--radius-panel)] border border-line bg-surface p-4 shadow-[var(--pk-shadow)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id="weekly-recap-title" className="flex items-center gap-2 text-base font-bold">
            <Calendar className="size-4 text-accent" aria-hidden />
            Weekly recap
          </h2>
          <p className="text-xs font-medium text-muted">{recap.weekLabel}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="quiet" size="md" icon={Share2} onClick={openShare}>
            Share
          </Button>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-page/65 px-3 py-2.5">
          <dt className="text-xs font-medium text-muted">Record</dt>
          <dd className="numeric mt-0.5 text-lg font-extrabold">
            {recap.wins}–{recap.losses}
          </dd>
          <dd className="numeric text-xs font-semibold text-muted">{recap.winRate}% win</dd>
        </div>
        <div className="rounded-xl bg-page/65 px-3 py-2.5">
          <dt className="text-xs font-medium text-muted">PickleRank</dt>
          <dd className={`numeric mt-0.5 text-lg font-extrabold ${deltaTone}`}>{deltaText}</dd>
          <dd className="text-xs font-semibold text-muted">7-day net</dd>
        </div>
        <div className="rounded-xl bg-page/65 px-3 py-2.5">
          <dt className="text-xs font-medium text-muted">Games</dt>
          <dd className="numeric mt-0.5 text-lg font-extrabold">{recap.matchesPlayed}</dd>
          <dd className="text-xs font-semibold text-muted">completed</dd>
        </div>
      </dl>

      {(recap.bestPartner || recap.closestRival || recap.newAchievements.length > 0) && (
        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="mt-3 flex min-h-10 w-full items-center justify-between rounded-xl border border-line/70 bg-page/55 px-3 text-xs font-bold text-text transition-colors hover:bg-raised"
        >
          <span className="flex items-center gap-1.5">
            {recap.winRate >= 70 && recap.matchesPlayed >= 3 && <Flame className="size-3.5 text-accent" aria-hidden />}
            See weekly highlights
          </span>
          <ChevronRight className="size-4 text-muted" aria-hidden />
        </button>
      )}

      <Sheet open={detailsOpen} onClose={() => setDetailsOpen(false)} title="Weekly highlights">
        {detailsOpen && (
          <div className="flex flex-col gap-2.5 pb-2">
            <p className="text-xs font-semibold text-muted">{recap.weekLabel}</p>
            {recap.bestPartner && (
              <Link
                to={`/players/${recap.bestPartner.playerId}`}
                onClick={() => setDetailsOpen(false)}
                className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-page/55 px-3.5 py-3 text-sm transition-colors hover:bg-raised"
              >
                <span className="flex items-center gap-2 font-semibold text-muted">
                  <Users className="size-4 text-accent" aria-hidden />
                  Best partner
                </span>
                <span className="truncate font-bold text-text">
                  {nameOf(recap.bestPartner.playerId)} ({recap.bestPartner.wins}W in {recap.bestPartner.games})
                </span>
              </Link>
            )}
            {recap.closestRival && (
              <Link
                to={`/players/${recap.closestRival.playerId}`}
                onClick={() => setDetailsOpen(false)}
                className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-page/55 px-3.5 py-3 text-sm transition-colors hover:bg-raised"
              >
                <span className="flex items-center gap-2 font-semibold text-muted">
                  <Swords className="size-4 text-accent" aria-hidden />
                  Top rivalry
                </span>
                <span className="truncate font-bold text-text">
                  {nameOf(recap.closestRival.playerId)} ({recap.closestRival.wins}–{recap.closestRival.losses})
                </span>
              </Link>
            )}
            {recap.newAchievements.length > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-page/55 px-3.5 py-3 text-sm">
                <span className="flex items-center gap-2 font-semibold text-muted">
                  <Trophy className="size-4 text-amber-400" aria-hidden />
                  New badges
                </span>
                <span className="truncate font-bold text-text">
                  {recap.newAchievements.map((a) => a.title).join(', ')}
                </span>
              </div>
            )}
            <Button variant="primary" size="md" icon={Share2} className="mt-1 w-full" onClick={() => { setDetailsOpen(false); openShare() }}>
              Share weekly recap
            </Button>
          </div>
        )}
      </Sheet>

      <LazyShareCardSheet card={shareCard} onClose={() => setShareCard(null)} />
    </section>
  )
}
