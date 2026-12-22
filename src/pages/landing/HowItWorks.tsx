/**
 * How it works: four steps, each with a small working preview of that screen.
 * Phone/tablet: a vertical timeline; the step at the middle of the screen plays and
 * the rail fills to it. Desktop (lg): four columns that play in turn while in view.
 * Reduced motion: every step shows its finished state and the rail is full.
 */
import { Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { STEPS } from './content'
import { DEMO } from './demo'
import { reducedMotion, useLoop } from './motion'

type Phase = 'before' | 'playing' | 'done'

export function HowItWorks() {
  const listRef = useRef<HTMLOListElement>(null)
  const [active, setActive] = useState(0)
  const [still, setStill] = useState(false)

  useEffect(() => {
    const ol = listRef.current
    if (!ol) return
    if (reducedMotion() || !('IntersectionObserver' in window)) {
      setStill(true)
      setActive(STEPS.length - 1)
      return
    }
    const wide = window.matchMedia('(min-width: 1024px)')
    let timer: ReturnType<typeof setInterval> | undefined
    const stop = () => clearInterval(timer)

    // Desktop: cycle through the steps while the list is on screen.
    const listIO = new IntersectionObserver((entries) => {
      stop()
      if (!wide.matches || !entries.some((e) => e.isIntersecting)) return
      timer = setInterval(() => setActive((a) => (a + 1) % STEPS.length), 3200)
    }, { threshold: 0.4 })
    // Phone/tablet: whichever step crosses the middle band plays.
    const stepIO = new IntersectionObserver((entries) => {
      if (wide.matches) return
      for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step))
    }, { rootMargin: '-42% 0px -48% 0px' })

    listIO.observe(ol)
    ol.querySelectorAll('[data-step]').forEach((li) => stepIO.observe(li))
    return () => {
      stop()
      listIO.disconnect()
      stepIO.disconnect()
    }
  }, [])

  const phase = (i: number): Phase => (still || i < active ? 'done' : i === active ? 'playing' : 'before')
  const progress = (active + 1) / STEPS.length

  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-20 bg-text py-20 text-page sm:py-24">
      <div className="mx-auto max-w-6xl px-5">
        <h2 id="how-title" data-reveal className="display text-[clamp(2.25rem,8vw,4rem)]">How it works.</h2>
        <p data-reveal className="mt-4 max-w-md text-lg text-page/75 [text-wrap:pretty]">
          From showing up to moving up, in four steps. Here is a typical night at the courts.
        </p>

        <ol ref={listRef} className="relative mt-12 grid gap-10 lg:mt-14 lg:grid-cols-4 lg:gap-6">
          {/* the rail: vertical on phones, horizontal on desktop */}
          <span aria-hidden className="absolute top-6 bottom-6 left-[1.40625rem] w-[3px] rounded-full bg-page/15 lg:hidden" />
          <span aria-hidden className="absolute top-6 bottom-6 left-[1.40625rem] w-[3px] origin-top rounded-full bg-page transition-transform duration-700 ease-snap lg:hidden" style={{ transform: `scaleY(${progress})` }} />
          <span aria-hidden className="absolute top-[1.40625rem] right-6 left-6 hidden h-[3px] rounded-full bg-page/15 lg:block" />
          <span aria-hidden className="absolute top-[1.40625rem] right-6 left-6 hidden h-[3px] origin-left rounded-full bg-page transition-transform duration-700 ease-snap lg:block" style={{ transform: `scaleX(${progress})` }} />

          {STEPS.map((s, i) => {
            const p = phase(i)
            return (
              <li key={s.title} data-step={i} aria-current={!still && p === 'playing' ? 'step' : undefined} className="relative grid grid-cols-[3rem_minmax(0,1fr)] gap-4 lg:grid-cols-1">
                <span
                  aria-hidden
                  className={`brand-display numeric relative z-10 grid size-12 place-items-center rounded-full text-2xl transition-[background-color,color,transform] duration-200 ease-snap ${
                    p === 'playing' ? 'scale-110 bg-ball text-ink' : p === 'done' ? 'bg-page text-accent' : 'bg-text text-page/60 ring-[3px] ring-page/15 ring-inset'
                  }`}
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="display text-2xl sm:text-3xl">{s.title}</h3>
                  <p className="mt-2 text-page/75 [text-wrap:pretty]">{s.body}</p>
                  <div data-ui aria-hidden className={`mt-5 min-h-[8.75rem] rounded-2xl bg-page p-4 text-text transition-opacity duration-300 ease-snap ${p === 'before' ? 'opacity-60' : 'opacity-100'}`}>
                    {i === 0 && <PickFriends phase={p} />}
                    {i === 1 && <BuildTeams phase={p} />}
                    {i === 2 && <PlayMatch phase={p} />}
                    {i === 3 && <RankChange phase={p} />}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

const on = (p: Phase) => p !== 'before'

function PickFriends({ phase }: { phase: Phase }) {
  const here = 4
  return (
    <>
      <p className="text-xs font-bold text-muted">Who's here today?</p>
      <div className="mt-3 grid grid-cols-6 gap-1.5">
        {DEMO.squad.map((p, i) => {
          const ticked = i < here && on(phase)
          return (
            <span
              key={p.name}
              style={{ transitionDelay: ticked && phase === 'playing' ? `${120 + i * 160}ms` : '0ms' }}
              className={`relative grid aspect-square place-items-center rounded-xl text-xs font-extrabold transition-[background-color,transform] duration-200 ease-snap ${ticked ? 'scale-105 bg-ball text-ink' : 'bg-surface text-text'}`}
            >
              {p.avatar}
              {ticked && <Check className="absolute -top-1 -right-1 size-4 rounded-full bg-pickle p-0.5 text-ink" strokeWidth={4} />}
            </span>
          )
        })}
      </div>
      <p className="mt-3 text-sm font-bold">
        <span className={`transition-colors duration-300 ${on(phase) ? 'text-accent' : 'text-muted'}`}>{on(phase) ? here : 0} playing</span>
        <span className="text-muted"> · {on(phase) ? DEMO.squad.length - here : DEMO.squad.length} resting</span>
      </p>
    </>
  )
}

function BuildTeams({ phase }: { phase: Phase }) {
  const t = DEMO.teams
  return (
    <>
      <div className="flex rounded-full bg-surface p-1 text-xs font-extrabold">
        <span className="flex-1 rounded-full py-1.5 text-center text-muted">Random</span>
        <span className={`flex-1 rounded-full py-1.5 text-center transition-colors duration-300 ${on(phase) ? 'bg-ball text-ink' : 'text-muted'}`}>Balanced</span>
      </div>
      <div className="mt-3 grid gap-2">
        {[t.a, t.b].map((team, i) => (
          <div
            key={team.names}
            style={{ transitionDelay: phase === 'playing' ? `${250 + i * 160}ms` : '0ms' }}
            className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-extrabold transition-[opacity,transform] duration-500 ease-snap ${i === 0 ? 'bg-pickle text-ink' : 'bg-surface'} ${on(phase) ? 'translate-x-0 opacity-100' : (i === 0 ? '-translate-x-3' : 'translate-x-3') + ' opacity-0'}`}
          >
            <span>{team.names}</span>
            <span className="numeric text-xs">avg {team.avg}</span>
          </div>
        ))}
      </div>
    </>
  )
}

function PlayMatch({ phase }: { phase: Phase }) {
  const tick = useLoop(5, 1300, phase === 'playing')
  const [fa, fb] = DEMO.liveMatch.final
  const a = phase === 'done' ? fa : 3 + tick
  const b = phase === 'done' ? fb : 3
  const call = phase === 'done' ? 'Final' : `Call ${a}-${b}-1 · ${DEMO.liveMatch.server} serves`
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div className="relative flex flex-col items-start rounded-xl bg-ball px-3 py-2 text-ink">
          <span className="text-xs font-extrabold">{DEMO.teams.a.names}</span>
          <span key={a} className="brand-display numeric animate-[pop_260ms_var(--ease-snap)] text-5xl">{a}</span>
          {phase === 'playing' && <span key={`tap${a}`} className="pointer-events-none absolute inset-0 animate-[tap_700ms_var(--ease-snap)_both] rounded-xl ring-4 ring-ink/30" />}
        </div>
        <div className="flex flex-col items-start rounded-xl bg-surface px-3 py-2">
          <span className="text-xs font-extrabold text-muted">{DEMO.teams.b.names}</span>
          <span className="brand-display numeric text-5xl text-muted">{b}</span>
        </div>
      </div>
      <p className="mt-3 text-sm font-bold text-muted">{call}</p>
    </>
  )
}

function RankChange({ phase }: { phase: Phase }) {
  const d = DEMO.delta
  return (
    <div className="grid gap-2">
      {DEMO.swing.map((r) => (
        <div key={r.name} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2">
          <span className="grid size-8 place-items-center rounded-full bg-raised text-xs font-extrabold">{r.avatar}</span>
          <span className="flex-1 font-extrabold">{r.name}</span>
          <Tween from={r.rating - r.sign * d} to={r.rating} run={phase} className="brand-display numeric text-3xl" />
          <span className={`w-11 text-right text-xs font-extrabold transition-opacity duration-500 ${on(phase) ? 'opacity-100' : 'opacity-0'} ${r.sign > 0 ? 'text-accent' : 'text-live'}`}>
            {r.sign > 0 ? '▲' : '▼'} {d}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Shows `from` before, counts to `to` while playing, holds `to` when done. */
function Tween({ from, to, run, className }: { from: number; to: number; run: Phase; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (run !== 'playing' || reducedMotion()) {
      el.textContent = String(run === 'before' ? from : to)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 1100)
      el.textContent = String(Math.round(from + (to - from) * (1 - (1 - p) ** 4)))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [from, to, run])
  return <span ref={ref} className={className}>{to}</span>
}
