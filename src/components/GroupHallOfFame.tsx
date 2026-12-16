import { Award, Crown, Flame, TrendingUp, Trophy, Users } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { League } from '../app/league'
import { buildGroupHallOfFame, type HallOfFameAward } from '../domain/hallOfFame'

const AWARD_ICON: Record<HallOfFameAward['id'], typeof Crown> = {
  king: Crown,
  'most-wins': Trophy,
  streak: Flame,
  duo: Users,
  'most-improved': TrendingUp,
}

const AWARD_TINT: Record<HallOfFameAward['id'], string> = {
  king: 'border-amber-400/40 bg-amber-400/8 text-amber-400',
  'most-wins': 'border-accent/40 bg-accent/8 text-accent',
  streak: 'border-orange-400/40 bg-orange-400/8 text-orange-400',
  duo: 'border-sky-400/40 bg-sky-400/8 text-sky-400',
  'most-improved': 'border-purple-400/40 bg-purple-400/8 text-purple-400',
}

/**
 * Group Hall of Fame prestige showcase on GroupPage (M30).
 */
export function GroupHallOfFame({ league }: { league: League }) {
  const awards = useMemo(() => buildGroupHallOfFame(league), [league])
  if (awards.length === 0) return null

  return (
    <section aria-labelledby="hof-title" className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="hof-title" className="flex items-center gap-2 text-base font-bold">
          <Award className="size-4 text-accent" aria-hidden />
          Hall of fame
        </h2>
        <span className="text-xs font-semibold text-muted">All-time group records</span>
      </div>
      <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {awards.map((a) => {
          const Icon = AWARD_ICON[a.id]
          const body = (
            <div className="flex items-start gap-3">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl border ${AWARD_TINT[a.id]}`}>
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-muted">{a.title}</p>
                <p className="mt-0.5 truncate text-sm font-bold text-text">{a.holder}</p>
                <p className="numeric mt-0.5 text-xs font-semibold text-accent">{a.stat}</p>
              </div>
            </div>
          )
          return (
            <li key={a.id}>
              {a.playerId ? (
                <Link
                  to={`/players/${a.playerId}`}
                  className="block rounded-2xl border border-line bg-surface p-3.5 transition-colors hover:bg-raised"
                >
                  {body}
                </Link>
              ) : (
                <div className="rounded-2xl border border-line bg-surface p-3.5">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
