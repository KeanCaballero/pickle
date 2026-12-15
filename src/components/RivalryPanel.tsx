import { Share2 } from 'lucide-react'
import type { RecordStats, RivalrySummary } from '../domain/rivalry'
import { Avatar, Button, Chip } from '../ui'

const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}%`)
const shortDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

interface Props {
  meName: string
  themName: string
  themAvatar?: string
  summary: RivalrySummary
  incomplete?: boolean
  onShare?: () => void
  tone?: 'ball' | 'surface'
  labels?: { against: string; together: string }
}

function Split({ label, rec, mutedClass }: { label: string; rec: RecordStats; mutedClass: string }) {
  return (
    <div>
      <dt className={`text-[0.8125rem] font-semibold ${mutedClass}`}>{label}</dt>
      <dd className="numeric mt-0.5 text-[1.75rem] leading-none font-semibold">
        {rec.wins}–{rec.losses}
      </dd>
      <dd className={`mt-1 text-xs font-semibold ${mutedClass}`}>
        {rec.games ? `${rec.games} ${rec.games === 1 ? 'match' : 'matches'} · ${pct(rec.winRate)}` : 'No matches'}
      </dd>
    </div>
  )
}

/** Head-to-head comparison card (M15): against vs together, singles vs doubles, recent results. */
export function RivalryPanel({
  meName,
  themName,
  themAvatar,
  summary,
  incomplete,
  onShare,
  tone = 'surface',
  labels = { against: 'Against', together: 'Together' },
}: Props) {
  const ball = tone === 'ball'
  const muted = ball ? 'opacity-75' : 'text-muted'
  const chipTone = summary.label === 'Close rivalry' ? 'live' : summary.label === 'Leading' ? 'win' : 'loss'

  return (
    <section
      aria-label={`${meName} vs ${themName}`}
      className={`rounded-[1.375rem] p-4 ${ball ? 'bg-ball text-ink' : 'bg-surface text-text shadow-[var(--pk-shadow)]'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {themAvatar && <Avatar avatar={themAvatar} size="sm" />}
          <div className="min-w-0">
            <h3 className="truncate text-lg font-extrabold">{meName} vs {themName}</h3>
            {summary.label && !ball && <Chip tone={chipTone}>{summary.label}</Chip>}
            {summary.label && ball && <span className="text-xs font-bold opacity-80">{summary.label}</span>}
          </div>
        </div>
        {onShare && summary.against.games > 0 && (
          <Button variant="quiet" size="md" icon={Share2} onClick={onShare} aria-label={`Share ${meName} vs ${themName} rivalry`}>
            Share
          </Button>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3">
        <Split label={labels.against} rec={summary.against} mutedClass={muted} />
        <Split label={labels.together} rec={summary.together} mutedClass={muted} />
      </dl>

      {summary.against.games > 0 && (
        <dl className={`mt-3 grid grid-cols-2 gap-3 border-t pt-3 text-xs ${ball ? 'border-ink/15' : 'border-line'}`}>
          <div>
            <dt className={`font-semibold ${muted}`}>Singles against</dt>
            <dd className="numeric font-bold">{summary.singles.games ? `${summary.singles.wins}–${summary.singles.losses} (${pct(summary.singles.winRate)})` : '—'}</dd>
          </div>
          <div>
            <dt className={`font-semibold ${muted}`}>Doubles against</dt>
            <dd className="numeric font-bold">{summary.doubles.games ? `${summary.doubles.wins}–${summary.doubles.losses} (${pct(summary.doubles.winRate)})` : '—'}</dd>
          </div>
        </dl>
      )}

      {summary.recent.length > 0 && (
        <div className={`mt-3 border-t pt-3 ${ball ? 'border-ink/15' : 'border-line'}`}>
          <p className={`mb-1.5 text-xs font-semibold ${muted}`}>Recent against</p>
          <ul className="flex flex-col gap-1.5 text-sm">
            {summary.recent.slice(0, 5).map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">
                  <span className="font-bold">{g.won ? 'W' : 'L'}</span> · {g.format === 'doubles' ? 'Doubles' : 'Singles'} · {shortDay(g.finished_at)}
                </span>
                <span className="numeric shrink-0 font-extrabold">
                  {g.myPoints}–{g.theirPoints}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {incomplete && (
        <p className={`mt-3 text-xs ${muted}`}>Based on loaded history. Connect to load older matches.</p>
      )}
    </section>
  )
}
