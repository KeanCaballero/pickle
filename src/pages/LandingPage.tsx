import { Check, Megaphone, Plus, Sparkles, Trophy, Volume2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '../components/Logo'
import { Button } from '../ui'
import { CAPABILITIES, FAQ, HERO_LINE } from './landing/content'
import { DEMO } from './landing/demo'
import { HeroArt } from './landing/HeroArt'
import { HowItWorks } from './landing/HowItWorks'
import { BorderBeam, FeatureMarquee, NumberTicker, SpotlightCard } from './landing/MagicAccents'
import { useInView, useLoop, useReveal } from './landing/motion'
import { useLandingMotion } from './landing/useLandingMotion'

const HeroCourt3D = lazy(() => import('./landing/HeroCourt3D').then((m) => ({ default: m.HeroCourt3D })))

/** Flagship public landing page (Track 2). Classic backup lives at LandingPageClassic (/classic). */
export function LandingPage() {
  const root = useRef<HTMLDivElement>(null)
  const pointerRef = useRef({ x: 0, y: 0 })
  const scrollRef = useRef(0)

  useReveal(root)
  useLandingMotion(root, scrollRef)

  return (
    <div ref={root} data-landing-variant="flagship" className="overflow-x-clip">
      <a
        href="#main"
        className="fixed top-3 left-3 z-50 -translate-y-24 rounded-full bg-ball px-4 py-2 font-bold text-ink transition-transform duration-150 ease-snap focus:translate-y-0"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <Hero pointerRef={pointerRef} scrollRef={scrollRef} />
        <TaglineBand />
        <BentoFeatures />
        <LiveAndSpectator />
        <RankingsAndRivalry />
        <OfflineBand />
        <HowItWorks />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}

const H2 = 'display text-[clamp(2.25rem,7vw,4rem)] [text-wrap:balance]'
const LEAD = 'mt-4 max-w-lg text-lg text-muted [text-wrap:pretty]'
const at = (i: number) => ({ '--i': i }) as CSSProperties

// --- Nav ---------------------------------------------------------------------
const NAV = [
  { id: 'features', label: 'Features' },
  { id: 'how', label: 'How it works' },
  { id: 'faq', label: 'Questions' },
]
const NAV_IDS = NAV.map((l) => l.id)

function useActiveSection(ids: string[]) {
  const [active, setActive] = useState<string | null>(null)
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(e.target.id)
          else setActive((a) => (a === e.target.id ? null : a))
        }),
      { rootMargin: '-45% 0px -50% 0px' },
    )
    ids.forEach((id) => {
      const el = document.getElementById(id)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [ids])
  return active
}

function Navbar() {
  const [open, setOpen] = useState(false)
  const active = useActiveSection(NAV_IDS)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className="sticky top-0 z-30 border-b border-line/50 bg-page/88 backdrop-blur-md">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link to="/" aria-label="PICKLE home">
          <Logo />
        </Link>
        <ul className="hidden items-center gap-8 md:flex">
          {NAV.map((l) => (
            <li key={l.id}>
              <a
                href={`#${l.id}`}
                aria-current={active === l.id ? 'location' : undefined}
                className="group relative py-2 text-sm font-bold text-muted transition-colors hover:text-text aria-[current]:text-text"
              >
                {l.label}
                <span
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 rounded-full bg-accent transition-transform duration-200 ease-snap group-hover:scale-x-100 group-aria-[current]:scale-x-100"
                />
              </a>
            </li>
          ))}
          <li>
            <Button size="md" to="/profiles">
              Open PICKLE
            </Button>
          </li>
        </ul>
        <button
          className="pressable relative size-11 rounded-full md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          <span
            aria-hidden
            className={`absolute inset-x-3 top-[1.0625rem] h-0.5 rounded-full bg-text transition-transform duration-200 ease-drawer ${
              open ? 'translate-y-1 rotate-45' : ''
            }`}
          />
          <span
            aria-hidden
            className={`absolute inset-x-3 top-[1.5625rem] h-0.5 rounded-full bg-text transition-transform duration-200 ease-drawer ${
              open ? '-translate-y-1 -rotate-45' : ''
            }`}
          />
        </button>
      </nav>
      <div
        id="mobile-menu"
        inert={!open}
        className={`grid transition-[grid-template-rows] duration-200 ease-drawer md:hidden ${
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="overflow-hidden">
          <ul className="flex flex-col gap-1 bg-surface px-5 pt-3 pb-5">
            {NAV.map((l, i) => (
              <li
                key={l.id}
                style={{ transitionDelay: open ? `${60 + i * 40}ms` : '0ms' }}
                className={`transition-[opacity,transform] duration-200 ease-snap ${
                  open ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
                }`}
              >
                <a href={`#${l.id}`} onClick={() => setOpen(false)} className="flex min-h-12 items-center text-lg font-bold">
                  {l.label}
                </a>
              </li>
            ))}
            <li
              style={{ transitionDelay: open ? '160ms' : '0ms' }}
              className={`mt-2 transition-[opacity,transform] duration-200 ease-snap ${
                open ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
              }`}
            >
              <Button className="w-full" to="/profiles">
                Open PICKLE
              </Button>
            </li>
          </ul>
        </div>
      </div>
    </header>
  )
}

// --- Flagship 3D Hero --------------------------------------------------------
function Hero({
  pointerRef,
  scrollRef,
}: {
  pointerRef: React.RefObject<{ x: number; y: number }>
  scrollRef: React.RefObject<number>
}) {
  const handleMove = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
    const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1)
    pointerRef.current.x = Math.max(-1, Math.min(1, nx))
    pointerRef.current.y = Math.max(-1, Math.min(1, ny))
  }

  const handleLeave = () => {
    pointerRef.current.x = 0
    pointerRef.current.y = 0
  }

  return (
    <section
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pt-8 pb-16 sm:gap-12 lg:grid-cols-[1.08fr_1fr] lg:pt-16 lg:pb-24"
    >
      <span
        aria-hidden
        className="brand-display pointer-events-none absolute -top-2 left-1/2 -z-10 -translate-x-1/2 text-[34vw] leading-none text-surface lg:text-[22rem]"
      >
        PICKLE
      </span>
      <div>
        <p
          data-hero-stagger
          className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-extrabold text-text"
        >
          <span aria-hidden className="size-2 rounded-full bg-ball" />
          Court-side scoring · PickleRank · Tournaments
        </p>
        <h1
          data-animate="hero-heading"
          data-hero-stagger
          className="brand-display mt-5 text-[clamp(2.35rem,8.4vw,3.65rem)] lg:text-[clamp(3rem,4.5vw,4.5rem)]"
        >
          <span className="block whitespace-nowrap">Score every rally.</span>
          <span className="block whitespace-nowrap text-accent">Track every rank.</span>
        </h1>
        <p data-hero-stagger className="mt-5 max-w-[44ch] text-lg text-muted [text-wrap:pretty]">
          {HERO_LINE}
        </p>
        <div data-hero-stagger className="mt-7 flex flex-wrap gap-3">
          <Button to="/profiles">Open PICKLE</Button>
          <Button variant="quiet" href="#how">
            See how it works
          </Button>
        </div>
        <dl data-hero-stagger className="mt-8 grid max-w-md grid-cols-3 gap-3 border-t border-line/70 pt-5">
          <div>
            <dt className="text-xs font-bold text-muted">Scoring</dt>
            <dd className="numeric mt-0.5 text-base font-extrabold">0-0-2 live</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">Offline</dt>
            <dd className="mt-0.5 text-base font-extrabold">Zero signal ok</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">Brackets</dt>
            <dd className="mt-0.5 text-base font-extrabold">Up to 32 teams</dd>
          </div>
        </dl>
      </div>
      <div data-hero-stagger>
        <Suspense fallback={<HeroArt />}>
          <HeroCourt3D pointerRef={pointerRef} scrollRef={scrollRef} />
        </Suspense>
      </div>
    </section>
  )
}

// --- Scroll-Scrubbed Tagline + Marquee ---------------------------------------
function TaglineBand() {
  const text = 'Every rally you play turns into a score, a rank, and a rivalry with your friends.'
  const words = text.split(' ')
  return (
    <section className="border-y border-line/60 bg-surface/40 py-14 sm:py-18">
      <div
        data-scrub-tagline
        className="mx-auto grid max-w-6xl gap-6 px-5 pb-10 lg:grid-cols-[1.45fr_1fr] lg:items-end"
      >
        <p className="display max-w-[34ch] text-[clamp(1.5rem,2.5vw,2.35rem)] leading-[1.22] [text-wrap:balance]">
          {words.map((w, i) => (
            <span key={i} data-scrub-word className="inline-block">
              {w}&nbsp;
            </span>
          ))}
        </p>
        <p className="max-w-[38ch] text-base text-muted [text-wrap:pretty] lg:justify-self-end">
          Built for real nights at the court: balanced Roulette rotations, hands-free voice calls, and instant PickleRank updates.
        </p>
      </div>
      <FeatureMarquee items={CAPABILITIES} />
    </section>
  )
}

// --- Flagship Bento Grid (Core + M15-M31) ------------------------------------
function BentoFeatures() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-5">
        <h2 id="features-title" className={H2}>
          Everything from first serve to season crown.
        </h2>
        <p className={LEAD}>
          From quick drop-in rotations to double-elimination tournaments, voice calls, and collectible profile FX.
        </p>

        <div className="mt-10 grid gap-4 md:grid-cols-6">
          {/* Featured wide card with restrained BorderBeam */}
          <SpotlightCard
            data-bento-card
            className="rounded-[var(--radius-panel)] border border-line bg-surface p-6 md:col-span-4"
          >
            <BorderBeam />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 rounded-full bg-ball px-2.5 py-1 text-xs font-extrabold text-ink">
                  <Trophy className="size-3.5" aria-hidden />
                  {DEMO.tournament.format}
                </p>
                <h3 className="mt-3 text-2xl font-bold">Tournaments</h3>
                <p className="mt-1.5 max-w-md text-[0.9375rem] text-muted [text-wrap:pretty]">
                  Run round robin, single elimination, or pools into double elimination. PICKLE seeds pairs by PickleRank, calls the next court, and crowns the champion.
                </p>
              </div>
            </div>
            <div
              data-ui
              aria-hidden
              className="mt-5 grid gap-2 rounded-2xl bg-page p-4 sm:grid-cols-[1.2fr_1fr]"
            >
              <div className="grid gap-1.5 text-xs font-extrabold">
                <div className="flex items-center justify-between rounded-xl bg-ball px-3 py-2 text-ink">
                  <span>{DEMO.teams.a.names}</span>
                  <span className="numeric">11</span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-surface px-3 py-2 text-muted">
                  <span>{DEMO.teams.b.names}</span>
                  <span className="numeric">8</span>
                </div>
              </div>
              <div className="flex flex-col justify-between rounded-xl bg-surface p-3 text-xs">
                <span className="font-bold text-muted">{DEMO.tournament.courtCall}</span>
                <span className="mt-2 font-extrabold text-accent">Winner advances to Final</span>
              </div>
            </div>
          </SpotlightCard>

          {/* Roulette */}
          <SpotlightCard
            data-bento-card
            className="rounded-[var(--radius-panel)] border border-line bg-surface p-6 md:col-span-2"
          >
            <h3 className="text-xl font-bold">Pickle Roulette</h3>
            <p className="mt-1.5 text-[0.9375rem] text-muted [text-wrap:pretty]">
              Random or balanced teams across multiple courts. Whoever waited plays next.
            </p>
            <div data-ui aria-hidden className="mt-5 grid h-28 place-items-center rounded-2xl bg-page p-3">
              <RoulettePreview />
            </div>
          </SpotlightCard>

          {/* Courtside Voice Announcer */}
          <SpotlightCard
            data-bento-card
            className="rounded-[var(--radius-panel)] border border-line bg-surface p-6 md:col-span-2"
          >
            <div className="inline-flex size-9 items-center justify-center rounded-xl bg-raised text-accent">
              <Megaphone className="size-4" aria-hidden />
            </div>
            <h3 className="mt-3 text-xl font-bold">Voice announcer</h3>
            <p className="mt-1.5 text-[0.9375rem] text-muted [text-wrap:pretty]">
              Hands-free score calls and offline Web Audio SFX straight through your phone or Bluetooth speaker.
            </p>
            <div data-ui aria-hidden className="mt-4 flex items-center gap-3 rounded-2xl bg-page px-3.5 py-3">
              <Volume2 className="size-4 shrink-0 text-accent" />
              <span className="text-xs font-extrabold">{DEMO.announcerCall}</span>
            </div>
          </SpotlightCard>

          {/* Visual FX & Share Cards */}
          <SpotlightCard
            data-bento-card
            className="rounded-[var(--radius-panel)] border border-line bg-surface p-6 md:col-span-2"
          >
            <div className="inline-flex size-9 items-center justify-center rounded-xl bg-raised text-accent">
              <Sparkles className="size-4" aria-hidden />
            </div>
            <h3 className="mt-3 text-xl font-bold">Visual FX &amp; share cards</h3>
            <p className="mt-1.5 text-[0.9375rem] text-muted [text-wrap:pretty]">
              Unlock 27 animated profile banners through achievements and export crisp PNG flex cards for any match or rivalry.
            </p>
            <div data-ui aria-hidden className="mt-4 flex flex-wrap gap-1.5">
              {DEMO.vfx.map((fx, idx) => (
                <span
                  key={fx}
                  className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                    idx === 0 ? 'bg-ball text-ink' : 'bg-page text-text'
                  }`}
                >
                  {fx}
                </span>
              ))}
            </div>
          </SpotlightCard>

          {/* Kudos & Hall of Fame */}
          <SpotlightCard
            data-bento-card
            className="rounded-[var(--radius-panel)] border border-line bg-surface p-6 md:col-span-2"
          >
            <h3 className="text-xl font-bold">Kudos &amp; hall of fame</h3>
            <p className="mt-1.5 text-[0.9375rem] text-muted [text-wrap:pretty]">
              Send post-game skill tags in realtime, climb monthly challenges, and etch season champions into your group’s Hall of Fame.
            </p>
            <div data-ui aria-hidden className="mt-4 flex flex-wrap gap-1.5">
              {DEMO.kudos.map((tag) => (
                <span key={tag} className="rounded-full bg-page px-2.5 py-1 text-xs font-bold text-accent">
                  + {tag}
                </span>
              ))}
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  )
}

function RoulettePreview() {
  const [ref, inView] = useInView<HTMLDivElement>()
  const i = useLoop(6, 480, inView)
  return (
    <div ref={ref} className="grid grid-cols-3 gap-2">
      {DEMO.squad.map((p, j) => {
        const lit = j === i || j === (i + 3) % 6
        return (
          <span
            key={p.name}
            className={`grid size-9 place-items-center rounded-full text-xs font-extrabold transition-[background-color,color,transform] duration-150 ease-snap ${
              lit ? 'scale-110 bg-ball text-ink' : 'bg-raised text-text'
            }`}
          >
            {p.avatar}
          </span>
        )
      })}
    </div>
  )
}

// --- Unified Interactive Live Scoring + Sideline Spectator -------------------
function Ticks({ items, tone = 'dark' }: { items: string[]; tone?: 'dark' | 'light' }) {
  return (
    <ul className="mt-6 grid gap-3">
      {items.map((t) => (
        <li key={t} className="flex items-start gap-3 font-semibold">
          <span
            className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${
              tone === 'light' ? 'bg-page text-accent' : 'bg-raised text-accent'
            }`}
          >
            <Check className="size-3.5" strokeWidth={3.5} aria-hidden />
          </span>
          {t}
        </li>
      ))}
    </ul>
  )
}

function LiveAndSpectator() {
  const [mode, setMode] = useState<'scorer' | 'spectator'>('scorer')
  const [scoreA, setScoreA] = useState(DEMO.liveMatch.scoreA)
  const [scoreB, setScoreB] = useState(DEMO.liveMatch.scoreB)
  const [specRef, inView] = useInView<HTMLDivElement>()
  const specA = DEMO.spectator.scoreA + useLoop(5, 2400, inView && mode === 'spectator')

  const s = DEMO.liveMatch
  const spec = DEMO.spectator

  return (
    <section aria-labelledby="live-title" className="bg-text py-20 text-page sm:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
        <div>
          <div role="tablist" aria-label="Court view mode" className="inline-flex rounded-full bg-page/12 p-1">
            <button
              role="tab"
              type="button"
              aria-selected={mode === 'scorer'}
              onClick={() => setMode('scorer')}
              className={`rounded-full px-4 py-2 text-xs font-extrabold transition-colors ${
                mode === 'scorer' ? 'bg-ball text-ink' : 'text-page/80 hover:text-page'
              }`}
            >
              Live scorer
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={mode === 'spectator'}
              onClick={() => setMode('spectator')}
              className={`rounded-full px-4 py-2 text-xs font-extrabold transition-colors ${
                mode === 'spectator' ? 'bg-ball text-ink' : 'text-page/80 hover:text-page'
              }`}
            >
              Sideline spectator
            </button>
          </div>

          <h2 id="live-title" className={`${H2} mt-5`}>
            {mode === 'scorer' ? 'Live scoring.' : 'Watch from the sideline.'}
          </h2>
          <p className="mt-4 max-w-md text-lg text-page/75 [text-wrap:pretty]">
            {mode === 'scorer'
              ? 'Two big buttons, one per team. Tap a team on the right to try scoring a rally — PICKLE handles side-outs and the call.'
              : 'Sitting out this round? Open any live court and watch every point land in real time. Another player can take over scoring anytime.'}
          </p>
          <Ticks
            tone="light"
            items={
              mode === 'scorer'
                ? [
                    'Side outs and server rotation, handled automatically',
                    '0-0-2 start so the first fault is a side out',
                    'Hands-free call read out after every rally',
                    'One-tap undo for accidental taps',
                  ]
                : [
                    'Live court score updates as points are scored',
                    'See who is serving and who holds the scorecard',
                    'Seamless mid-game scorer handover if needed',
                  ]
            }
          />
        </div>

        <div ref={specRef} className="mx-auto w-full max-w-md">
          {mode === 'scorer' ? (
            <div data-ui className="rounded-[1.75rem] bg-page p-3 text-text shadow-[var(--pk-shadow-phone)]">
              <div className="flex items-center justify-between px-3 py-2 text-xs font-extrabold">
                <span>
                  Match {s.number} · Court {s.court}
                </span>
                <span className="rounded-full bg-ball px-2.5 py-1 text-ink">{s.server} serves</span>
              </div>
              <button
                type="button"
                onClick={() => setScoreA((v) => (v >= 11 ? 7 : v + 1))}
                className="pressable flex w-full items-center justify-between rounded-[1.25rem] bg-ball px-5 py-3 text-left text-ink"
              >
                <span className="text-xl leading-tight font-bold">
                  {s.teamA[0]}
                  <br />
                  {s.teamA[1]}
                </span>
                <span key={scoreA} className="brand-display numeric animate-[pop_260ms_var(--ease-snap)] text-[clamp(4.25rem,18vw,6rem)]">
                  {scoreA}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setScoreB((v) => (v >= 11 ? 5 : v + 1))}
                className="pressable mt-2 flex w-full items-center justify-between rounded-[1.25rem] bg-surface px-5 py-3 text-left text-text"
              >
                <span className="text-xl leading-tight font-bold text-muted">
                  {s.teamB[0]}
                  <br />
                  {s.teamB[1]}
                </span>
                <span key={scoreB} className="brand-display numeric text-[clamp(4.25rem,18vw,6rem)]">
                  {scoreB}
                </span>
              </button>
              <p className="flex justify-between px-3 pt-3 pb-1 text-sm font-bold">
                <span className="text-muted">Tap a team to score · Call</span>
                <span className="numeric text-accent">
                  {scoreA}-{scoreB}-1
                </span>
              </p>
            </div>
          ) : (
            <div data-ui className="mx-auto w-72 rounded-[2.5rem] border-[6px] border-raised bg-page p-3 text-text shadow-[var(--pk-shadow-phone)]">
              <div className="flex items-center justify-between px-2 py-2 text-xs font-extrabold">
                <span>
                  Match {spec.number} · Court {spec.court}
                </span>
                <span className="rounded-full bg-paddle px-2 py-0.5 text-ink">
                  <span className="live-dot">●</span> Live
                </span>
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between rounded-2xl bg-ball px-4 py-5 text-ink">
                  <span className="text-sm font-extrabold">
                    {spec.teamA[0]}
                    <br />
                    {spec.teamA[1]}
                  </span>
                  <span key={specA} className="brand-display numeric animate-[pop_240ms_var(--ease-snap)] text-7xl">
                    {specA}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-surface px-4 py-5">
                  <span className="text-sm font-extrabold text-muted">
                    {spec.teamB[0]}
                    <br />
                    {spec.teamB[1]}
                  </span>
                  <span className="brand-display numeric text-7xl">{spec.scoreB}</span>
                </div>
              </div>
              <p className="px-2 pt-3 pb-1 text-center text-xs text-muted">
                You’re watching · scored by {spec.scorer}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

// --- Rankings + Rivalry Story ------------------------------------------------
function RankingsAndRivalry() {
  const r = DEMO.rivalry
  const d = DEMO.duo
  return (
    <section aria-labelledby="ranks-title" className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
      <h2 id="ranks-title" className={H2}>
        Climb the ranks. Settle rivalries.
      </h2>
      <p className={LEAD}>
        PickleRank moves after every finished match. Beat a stronger pair to climb faster, and track every head-to-head and duo record.
      </p>

      <div className="mt-10 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <ol data-ui className="flex flex-col gap-2">
          {DEMO.ranks.map((row, i) => (
            <li
              key={row.name}
              data-bento-card
              className={`grid grid-cols-[1.75rem_2.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-4 py-3 ${
                i === 0 ? 'bg-ball text-ink' : 'border border-line/60 bg-surface'
              }`}
            >
              <span className="brand-display numeric text-3xl">{i + 1}</span>
              <span
                className={`grid size-10 place-items-center rounded-full text-sm font-extrabold ${
                  i === 0 ? 'bg-ink/15 text-ink' : 'bg-raised text-text'
                }`}
              >
                {row.avatar}
              </span>
              <span>
                <span className="block font-extrabold">
                  {row.name}{' '}
                  <span className={`numeric text-sm font-bold ${i === 0 ? 'opacity-70' : 'text-muted'}`}>
                    {row.w}-{row.l}
                  </span>
                </span>
                <span
                  role="img"
                  className="mt-1 flex gap-1"
                  aria-label={`Last five: ${[...row.form].map((f) => (f === 'W' ? 'win' : 'loss')).join(', ')}`}
                >
                  {[...row.form].map((f, j) => (
                    <span
                      key={j}
                      aria-hidden
                      className={`grid size-5 place-items-center rounded text-xs font-black ${
                        f === 'W'
                          ? i === 0
                            ? 'bg-page text-accent'
                            : 'bg-pickle text-ink'
                          : i === 0
                            ? 'bg-ink/15'
                            : 'bg-raised text-muted'
                      }`}
                    >
                      {f}
                    </span>
                  ))}
                </span>
              </span>
              <NumberTicker value={row.rating} from={1000} className="brand-display text-4xl" />
            </li>
          ))}
        </ol>

        <div className="grid gap-3">
          <SpotlightCard
            data-bento-card
            className="rounded-[var(--radius-panel)] border border-line bg-surface p-5 sm:p-6"
          >
            <p className="inline-flex rounded-full bg-paddle px-2.5 py-1 text-xs font-extrabold text-ink">
              Rivalry · {r.matches} matches
            </p>
            <div className="mt-4 flex items-end justify-between">
              <div>
                <p className="display text-3xl">{r.a}</p>
                <NumberTicker value={r.winsA} from={0} className="brand-display block text-6xl text-accent" />
              </div>
              <p className="display pb-4 text-xl text-muted">vs</p>
              <div className="text-right">
                <p className="display text-3xl">{r.b}</p>
                <NumberTicker value={r.winsB} from={0} className="brand-display block text-6xl" />
              </div>
            </div>
            <div
              className="mt-4 flex h-2 overflow-hidden rounded-full bg-raised"
              role="img"
              aria-label={`${r.a} leads ${r.winsA} to ${r.winsB}`}
            >
              <span className="bar-fill rounded-full bg-ball" style={{ width: `${(r.winsA / r.matches) * 100}%` }} />
            </div>
          </SpotlightCard>

          <article
            data-bento-card
            className="rounded-[var(--radius-panel)] bg-pickle p-5 text-ink sm:p-6"
          >
            <p className="inline-flex rounded-full bg-ink/12 px-2.5 py-1 text-xs font-extrabold text-ink">Best duo</p>
            <div className="mt-3 flex items-baseline justify-between gap-4">
              <p className="display text-3xl sm:text-4xl">
                {d.a} + {d.b}
              </p>
              <p className="brand-display numeric text-5xl">
                {d.w}-{d.l}
              </p>
            </div>
            <p className="mt-2 text-sm font-semibold">
              {Math.round((d.w / (d.w + d.l)) * 100)}% win rate together across {d.w + d.l} games.
            </p>
          </article>
        </div>
      </div>
    </section>
  )
}

// --- Offline-First Sync Band -------------------------------------------------
const SYNC = [
  { label: 'Offline', title: 'Keep scoring', note: 'Every point saves directly on your phone.', tone: 'bg-paddle text-ink' },
  { label: 'Syncing', title: 'Back in range', note: 'Saved points upload in exact rally order.', tone: 'bg-raised text-accent' },
  { label: 'All synced', title: 'Everyone sees it', note: 'Results and ratings update for your crew.', tone: 'bg-ball text-ink' },
]

function OfflineBand() {
  const [ref, inView] = useInView<HTMLOListElement>()
  const k = useLoop(3, 1900, inView)
  return (
    <section aria-labelledby="offline-title" className="bg-surface/50 py-20 sm:py-24">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[1fr_1.15fr] lg:items-center">
        <div>
          <h2 id="offline-title" className={H2}>
            Play without signal.
          </h2>
          <p className={LEAD}>
            Outdoor courts with dead zones? Keep scoring. Points save locally on your phone first and sync automatically once signal returns.
          </p>
        </div>
        <ol ref={ref} className="flex flex-col gap-3">
          {SYNC.map(({ label, title, note, tone }, i) => (
            <li
              key={label}
              data-bento-card
              className={`flex items-start justify-between gap-4 rounded-[var(--radius-panel)] border border-line/60 p-5 transition-colors duration-250 ease-snap ${
                k === i ? 'bg-raised' : 'bg-page'
              }`}
            >
              <div>
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="mt-1 text-muted [text-wrap:pretty]">{note}</p>
              </div>
              <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-extrabold ${tone}`}>
                {label}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

// --- FAQ ---------------------------------------------------------------------
function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 mx-auto max-w-3xl px-5 py-20 sm:py-24">
      <h2 id="faq-title" className={H2}>
        Questions.
      </h2>
      <div className="mt-8 flex flex-col gap-2">
        {FAQ.map((f, i) => (
          <details
            key={f.q}
            data-reveal
            style={at(i)}
            className="faq group rounded-2xl border border-line/60 bg-surface px-5"
          >
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[1.0625rem] font-bold [&::-webkit-details-marker]:hidden">
              {f.q}
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-raised text-accent transition-transform duration-200 ease-snap group-open:rotate-45"
              >
                <Plus className="size-4" strokeWidth={3} />
              </span>
            </summary>
            <p className="faq-a pr-10 pb-5 text-muted [text-wrap:pretty]">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

// --- Final CTA + Footer ------------------------------------------------------
function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="bg-surface/55">
      <div className="mx-auto max-w-6xl px-5 py-24 text-center sm:py-28">
        <svg aria-hidden viewBox="0 0 100 100" className="hero-ball mx-auto mb-6 size-16">
          <circle cx="50" cy="50" r="48" fill="var(--color-ball)" />
          <g fill="var(--color-ball-deep)">
            <circle cx="34" cy="30" r="6" />
            <circle cx="62" cy="24" r="6" />
            <circle cx="72" cy="52" r="6" />
            <circle cx="50" cy="70" r="6" />
            <circle cx="26" cy="58" r="6" />
            <circle cx="50" cy="46" r="5" />
          </g>
        </svg>
        <h2 id="cta-title" className="display text-[clamp(2.75rem,10vw,5.25rem)]">
          Ready to pickle?
        </h2>
        <p className="mx-auto mt-4 max-w-md text-lg text-muted [text-wrap:pretty]">
          Your next match is waiting. Grab your group’s invite link and jump in.
        </p>
        <div className="mt-8">
          <Button className="px-8" to="/profiles">
            Open PICKLE
          </Button>
        </div>
      </div>
    </section>
  )
}

function Footer() {
  const link = 'inline-flex min-h-10 items-center font-semibold text-text transition-colors hover:text-accent'
  return (
    <footer className="bg-page">
      <div className="mx-auto max-w-6xl px-5 pt-14 pb-10">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-[2fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Logo className="text-2xl text-text" />
            <p className="mt-3 max-w-xs text-muted [text-wrap:pretty]">
              Play. Compete. Improve. A pickleball companion for your group of friends.
            </p>
          </div>
          <nav aria-label="Explore">
            <h2 className="text-sm font-bold text-muted">Explore</h2>
            <ul className="mt-3 grid gap-1">
              <li>
                <a className={link} href="#how">
                  How it works
                </a>
              </li>
              <li>
                <a className={link} href="#features">
                  Features
                </a>
              </li>
              <li>
                <Link className={link} to="/profiles">
                  Open PICKLE
                </Link>
              </li>
            </ul>
          </nav>
          <nav aria-label="Help">
            <h2 className="text-sm font-bold text-muted">Help</h2>
            <ul className="mt-3 grid gap-1">
              <li>
                <Link className={link} to="/alerts">
                  Turn alerts guide
                </Link>
              </li>
              <li>
                <a className={link} href="#faq">
                  Questions
                </a>
              </li>
            </ul>
          </nav>
        </div>
        <p className="mt-12 text-sm text-muted">© {new Date().getFullYear()} PICKLE · Built for one group of friends.</p>
      </div>
    </footer>
  )
}
