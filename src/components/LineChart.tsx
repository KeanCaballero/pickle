/** A small SVG line chart: one point per game, left to right. No library. */
import { formatDelta } from '../domain/gameLine'
export interface Series {
  name: string
  values: number[]
  /** Tailwind stroke class, e.g. "stroke-accent". */
  className: string
}

const W = 320
const H = 120
const PAD = 6

export function LineChart({ title, label, series, min, max, format = (n) => String(Math.round(n)) }: {
  /** Shown above the chart. */
  title: string
  label: string
  series: Series[]
  min?: number
  max?: number
  format?: (n: number) => string
}) {
  const all = series.flatMap((s) => s.values)
  if (!all.length) return null
  let lo = min ?? Math.min(...all)
  let hi = max ?? Math.max(...all)
  if (hi === lo) {
    lo -= 1
    hi += 1
  }
  const longest = Math.max(...series.map((s) => s.values.length))
  const x = (i: number) => PAD + (longest > 1 ? (i / (longest - 1)) * (W - 2 * PAD) : (W - 2 * PAD) / 2)
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (H - 2 * PAD)

  // A fixed scale (win rate) only says where it is now; a rating also says how far it moved.
  const summary = (v: number[]) => {
    const now = `Now ${format(v.at(-1)!)}`
    if (min !== undefined || max !== undefined) return now
    return `${now} · ${formatDelta(Math.round(v.at(-1)! - v[0]!))} since first game`
  }

  return (
    <figure className="rounded-2xl bg-raised p-3">
      <p className="mb-2 text-[0.8125rem] font-semibold text-muted">{title}</p>
      <div className="grid grid-cols-[auto_1fr] gap-x-2">
        {/* Axis labels are HTML: the SVG stretches to fit, which would distort text. */}
        <div className="numeric flex h-32 flex-col justify-between py-0.5 text-right text-xs text-muted" aria-hidden>
          <span data-axis>{format(hi)}</span>
          <span data-axis>{format(lo)}</span>
        </div>
        <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} className="h-32 w-full" preserveAspectRatio="none">
          <line x1={PAD} x2={W - PAD} y1={y(hi)} y2={y(hi)} className="stroke-line" strokeWidth={1} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
          <line x1={PAD} x2={W - PAD} y1={y(lo)} y2={y(lo)} className="stroke-line" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          {series.map((s) =>
            s.values.length === 1 ? (
              <circle key={s.name} cx={x(0)} cy={y(s.values[0]!)} r={3} className={`${s.className} fill-current`} />
            ) : (
              <polyline
                key={s.name}
                points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
                fill="none"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className={s.className}
              />
            ),
          )}
        </svg>
        <span />
        <div className="mt-1 flex justify-between text-xs text-muted" aria-hidden>
          <span>First game</span>
          <span>Latest</span>
        </div>
      </div>
      <figcaption className="mt-2 flex flex-col gap-1 text-[0.8125rem]">
        {series.map((s) => (
          <span key={s.name} className="flex flex-wrap items-center gap-x-2">
            <span aria-hidden className={`inline-block h-0.5 w-3 ${s.className.replace('stroke-', 'bg-')}`} />
            {series.length > 1 && <span className="font-semibold">{s.name}</span>}
            <span className="numeric text-muted">{summary(s.values)}</span>
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
