import { Calendar, Flame, Share2, Swords, Trophy, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PlayerRow } from '../db/schema'
import { buildPlayerProfileCard, type ShareCardPayload } from '../domain/shareCard'
import { buildWeeklyRecap, type WeeklyMatchInput } from '../domain/weeklyRecap'
import { Button } from '../ui'
import { ShareCardSheet } from './ShareCardSheet'

/**
 * Weekly Player Recap Card on /home (M29).
 * Summarizes the last 7 days of matches, PickleRank delta, best partner,
 * closest rivalry, and lets players share a branded recap card in 1 tap.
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
  const [shareCard, setShareCard] = useState<ShareCardPayload | null>(null)
  const recap = useMemo(
    () => buildWeeklyRecap({ playerId: player.id, matches }),
    [player.id, matches],
  )

  if (recap.matchesPlayed === 0) return null

  const nameOf = (id: string) => players.get(id)?.display_name ?? 'Player'
  const deltaText = recap.ratingDelta > 0 ? `+${recap.ratingDelta}` : `${recap.ratingDelta}`
  const deltaTone = recap.ratingDelta > 0 ? 'text-win' : recap.ratingDelta < 0 ? 'text-fault' : 'text-muted'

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
        <Button
          variant="quiet"
          size="md"
          icon={Share2}
          onClick={() =>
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
          }
        >
          Share
        </Button>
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

      <div className="mt-3 flex flex-col gap-2">
        {recap.bestPartner && (
          <Link
            to={`/players/${recap.bestPartner.playerId}`}
            className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-page/55 px-3 py-2 text-xs transition-colors hover:bg-raised"
          >
            <span className="flex items-center gap-2 font-semibold text-muted">
              <Users className="size-3.5 text-accent" aria-hidden />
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
            className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-page/55 px-3 py-2 text-xs transition-colors hover:bg-raised"
          >
            <span className="flex items-center gap-2 font-semibold text-muted">
              <Swords className="size-3.5 text-accent" aria-hidden />
              Top rivalry
            </span>
            <span className="truncate font-bold text-text">
              {nameOf(recap.closestRival.playerId)} ({recap.closestRival.wins}–{recap.closestRival.losses})
            </span>
          </Link>
        )}
        {recap.newAchievements.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-page/55 px-3 py-2 text-xs">
            <span className="flex items-center gap-2 font-semibold text-muted">
              <Trophy className="size-3.5 text-amber-400" aria-hidden />
              New badges
            </span>
            <span className="truncate font-bold text-text">
              {recap.newAchievements.map((a) => a.title).join(', ')}
            </span>
          </div>
        )}
        {recap.winRate >= 70 && recap.matchesPlayed >= 3 && (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-accent">
            <Flame className="size-3.5" aria-hidden />
            Hot week — keep the momentum rolling!
          </p>
        )}
      </div>

      <ShareCardSheet card={shareCard} onClose={() => setShareCard(null)} />
    </section>
  )
}
