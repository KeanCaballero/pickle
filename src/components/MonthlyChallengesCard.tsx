import { CheckCircle2, Target } from 'lucide-react'
import { useMemo } from 'react'
import { computeMonthlyChallenges, type MonthlyMatchInput } from '../domain/challenges'

/**
 * Monthly Challenges progress card (M30).
 * Encourages participation, streaks, partner variety, and community kudos.
 */
export function MonthlyChallengesCard({
  playerId,
  matches,
  kudosReceived = 0,
  title = 'Monthly challenges',
}: {
  playerId: string
  matches: readonly MonthlyMatchInput[]
  kudosReceived?: number
  title?: string
}) {
  const summary = useMemo(
    () => computeMonthlyChallenges({ playerId, matches, kudosReceived }),
    [playerId, matches, kudosReceived],
  )

  return (
    <section
      aria-labelledby="monthly-challenges-title"
      className="mt-6 rounded-[var(--radius-panel)] border border-line bg-surface p-4 shadow-[var(--pk-shadow)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="monthly-challenges-title" className="flex items-center gap-2 text-base font-bold">
            <Target className="size-4 text-accent" aria-hidden />
            {title}
          </h2>
          <p className="text-xs font-medium text-muted">
            {summary.monthLabel} · {summary.groupMonthlyMatches} group {summary.groupMonthlyMatches === 1 ? 'game' : 'games'} played
          </p>
        </div>
        <span className="numeric rounded-full bg-raised px-3 py-1 text-xs font-bold text-accent">
          {summary.completedCount}/{summary.total} done
        </span>
      </div>

      <ul className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
        {summary.challenges.map((c) => (
          <li
            key={c.id}
            className={`rounded-2xl border p-3 ${
              c.completed ? 'border-win/40 bg-win/5' : 'border-line/80 bg-page/55'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-bold">
                  {c.completed && <CheckCircle2 className="size-4 shrink-0 text-win" aria-hidden />}
                  <span className="truncate">{c.title}</span>
                </p>
                <p className="mt-0.5 text-xs text-muted">{c.description}</p>
              </div>
              <span className={`numeric shrink-0 text-xs font-bold ${c.completed ? 'text-win' : 'text-muted'}`}>
                {c.current}/{c.goal}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-raised">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${c.completed ? 'bg-win' : 'bg-accent'}`}
                style={{ width: `${c.pct}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
