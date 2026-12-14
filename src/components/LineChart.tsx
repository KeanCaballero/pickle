/** A small SVG line chart: one point per game, left to right. No library. */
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

  return (
    <figure className="rounded-2xl bg-raised p-3">
      <p className="mb-1 text-xs font-semibold text-muted">{title}</p>
      <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} className="h-32 w-full" preserveAspectRatio="none">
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
      <figcaption className="mt-1 flex flex-wrap justify-between gap-x-4 text-xs text-muted">
        {series.map((s) => (
          <span key={s.name} className="numeric">
            <span aria-hidden className={`mr-1 inline-block h-0.5 w-3 align-middle ${s.className.replace('stroke-', 'bg-')}`} />
            {s.name}: {format(s.values[0]!)} → <strong className="text-chalk">{format(s.values.at(-1)!)}</strong>
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
