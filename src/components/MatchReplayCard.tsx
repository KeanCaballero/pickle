import { Activity, Flame, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { buildMatchReplay } from '../domain/replay'
import type { MatchEvent } from '../domain/types'

/**
 * Interactive Match Replay & Momentum Timeline (M29).
 * Plots point-by-point score differential, lead changes, side-outs, game points,
 * and biggest scoring run with Play/Pause and scrubbable timeline controls.
 */
export function MatchReplayCard({
  events,
  teamALabel,
  teamBLabel,
}: {
  events: readonly MatchEvent[]
  teamALabel: string
  teamBLabel: string
}) {
  const summary = useMemo(() => buildMatchReplay(events), [events])
  const [idx, setIdx] = useState(() => Math.max(0, summary.frames.length - 1))
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    setIdx(Math.max(0, summary.frames.length - 1))
    setPlaying(false)
  }, [summary.frames.length])

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setIdx((cur) => {
        if (cur >= summary.frames.length - 1) {
          setPlaying(false)
          return cur
        }
        return cur + 1
      })
    }, 600)
    return () => window.clearInterval(timer)
  }, [playing, summary.frames.length])

  if (!summary.hasPointByPoint || summary.frames.length < 3) return null

  const frame = summary.frames[Math.min(idx, summary.frames.length - 1)]!
  const lastIdx = summary.frames.length - 1
  const W = 320
  const H = 110
  const midY = H / 2
  const padX = 10
  const usableW = W - padX * 2
  const maxD = summary.maxAbsDiff

  const points = summary.frames.map((f, i) => {
    const x = padX + (i / Math.max(1, lastIdx)) * usableW
    const y = midY - (f.diff / maxD) * (midY - 14)
    return { x, y, f }
  })

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const areaD = `${pathD} L${points.at(-1)!.x.toFixed(1)},${midY} L${points[0]!.x.toFixed(1)},${midY} Z`
  const curPt = points[Math.min(idx, points.length - 1)]!

  function togglePlay() {
    if (playing) {
      setPlaying(false)
      return
    }
    if (idx >= lastIdx) setIdx(0)
    setPlaying(true)
  }

  return (
    <section
      aria-labelledby="replay-title"
      className="mt-5 rounded-[var(--radius-panel)] border border-line bg-surface p-4 shadow-[var(--pk-shadow)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="replay-title" className="flex items-center gap-2 text-base font-bold">
          <Activity className="size-4 text-accent" aria-hidden />
          Match replay &amp; momentum
        </h2>
        <span className="numeric rounded-full bg-raised px-2.5 py-0.5 text-xs font-bold text-muted">
          Rally {idx} / {lastIdx}
        </span>
      </div>

      {/* Live Replay Scoreboard Banner */}
      <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line/80 bg-page/70 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-muted">
            {frame.servingTeam === 'A' ? 'Serving: ' : ''}{teamALabel}
          </p>
          <p className="numeric text-2xl font-extrabold leading-tight">
            {frame.scoreA} <span className="text-muted">–</span> {frame.scoreB}
          </p>
          <p className="truncate text-xs font-semibold text-muted">
            {frame.servingTeam === 'B' ? 'Serving: ' : ''}{teamBLabel}
          </p>
        </div>
        <div className="text-right">
          <span className="inline-flex items-center rounded-full bg-raised px-2.5 py-1 text-xs font-bold text-text">
            {frame.label}
          </span>
          <p className="mt-1 text-xs text-muted">
            Serve: {frame.servingTeam === 'A' ? teamALabel : teamBLabel}
          </p>
        </div>
      </div>

      {/* Interactive SVG Momentum Wave */}
      <div className="mt-3 overflow-hidden rounded-2xl border border-line/70 bg-page/55 p-2">
        <div className="mb-1 flex items-center justify-between px-1 text-xs font-semibold text-muted">
          <span className="truncate">{teamALabel}</span>
          <span>Even</span>
          <span className="truncate">{teamBLabel}</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-28 w-full" role="img" aria-label="Score momentum timeline">
          <defs>
            <linearGradient id="pk-mom-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#cff26b" stopOpacity="0.34" />
              <stop offset="50%" stopColor="#cff26b" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.28" />
            </linearGradient>
          </defs>
          <line x1={padX} y1={midY} x2={W - padX} y2={midY} stroke="currentColor" strokeOpacity="0.16" strokeDasharray="3 3" />
          <path d={areaD} fill="url(#pk-mom-fill)" />
          <path d={pathD} fill="none" stroke="var(--color-accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

          {/* Highlight Lead Changes & Game Points */}
          {points
            .filter((p) => p.f.kind === 'lead_change' || p.f.kind === 'game_point')
            .map((p) => (
              <circle
                key={p.f.index}
                cx={p.x}
                cy={p.y}
                r="3.2"
                fill={p.f.kind === 'game_point' ? '#facc15' : '#c084fc'}
              />
            ))}

          {/* Current Scrubber Playhead */}
          <line x1={curPt.x} y1="6" x2={curPt.x} y2={H - 6} stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.2" />
          <circle cx={curPt.x} cy={curPt.y} r="5" fill="var(--color-accent)" stroke="var(--color-page)" strokeWidth="2" />
        </svg>
      </div>

      {/* Play / Pause / Step Scrubber */}
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          aria-label="Previous rally"
          disabled={idx <= 0}
          onClick={() => { setPlaying(false); setIdx((c) => Math.max(0, c - 1)) }}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-raised text-text disabled:opacity-40"
        >
          <SkipBack className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          aria-label={playing ? 'Pause replay' : 'Play replay'}
          onClick={togglePlay}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-ball text-ink transition-transform active:scale-95"
        >
          {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
        </button>
        <button
          type="button"
          aria-label="Next rally"
          disabled={idx >= lastIdx}
          onClick={() => { setPlaying(false); setIdx((c) => Math.min(lastIdx, c + 1)) }}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-raised text-text disabled:opacity-40"
        >
          <SkipForward className="size-4" aria-hidden />
        </button>
        <input
          type="range"
          aria-label="Scrub match timeline"
          min={0}
          max={lastIdx}
          value={idx}
          onChange={(e) => { setPlaying(false); setIdx(Number(e.target.value)) }}
          className="h-2 flex-1 cursor-pointer accent-[var(--color-accent)]"
        />
      </div>

      {/* Momentum Key Stats */}
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-page/60 px-2 py-2">
          <dt className="text-xs font-medium text-muted">Lead changes</dt>
          <dd className="numeric mt-0.5 text-base font-bold">{summary.leadChanges}</dd>
        </div>
        <div className="rounded-xl bg-page/60 px-2 py-2">
          <dt className="text-xs font-medium text-muted">Side-outs</dt>
          <dd className="numeric mt-0.5 text-base font-bold">{summary.sideOuts}</dd>
        </div>
        <div className="rounded-xl bg-page/60 px-2 py-2">
          <dt className="text-xs font-medium text-muted">Game points</dt>
          <dd className="numeric mt-0.5 text-base font-bold">{summary.gamePoints}</dd>
        </div>
      </dl>

      {summary.biggestRun && (
        <p className="mt-2.5 flex items-center gap-2 rounded-xl border border-line/70 bg-page/55 px-3 py-2 text-xs font-semibold">
          <Flame className="size-4 shrink-0 text-accent" aria-hidden />
          <span>
            Biggest swing: <strong className="text-text">{summary.biggestRun.points} straight</strong> by{' '}
            {summary.biggestRun.team === 'A' ? teamALabel : teamBLabel} ({summary.biggestRun.fromScore} → {summary.biggestRun.toScore})
          </span>
        </p>
      )}
    </section>
  )
}
