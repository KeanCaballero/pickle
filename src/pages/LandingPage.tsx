import { Check, CloudOff, RefreshCw, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '../components/Logo'
import { Button } from '../ui'
import { FAQ, HERO_LINE } from './landing/content'
import { DEMO } from './landing/demo'
import { HeroArt } from './landing/HeroArt'
import { HowItWorks } from './landing/HowItWorks'
import { CountUp, useInView, useLoop, useReveal } from './landing/motion'

/** Public landing page. All names/numbers come from ./landing/demo (marketing only). */
export function LandingPage() {
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)
  return (
    <div ref={root} className="overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ball focus:px-4 focus:py-2 focus:text-ink">
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <Hero />
        <TaglineReveal />
        <Features />
        <LiveScoring />
        <Rankings />
        <Rivalry />
        <Spectator />
        <Offline />
        <HowItWorks />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}

const H2 = 'display text-[clamp(2.25rem,8vw,4rem)] [text-wrap:balance]'
const LEAD = 'mt-4 max-w-lg text-lg text-muted [text-wrap:pretty]'
/** Stagger index for [data-reveal] children. */
const at = (i: number) => ({ '--i': i }) as CSSProperties

// --- Nav -------------------------------------------------------------------
const NAV = [
  { id: 'how', label: 'How it works' },
  { id: 'features', label: 'Features' },
]

/** Which of the nav's sections is under the middle of the screen. */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState<string | null>(null)
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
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
    <header className="sticky top-0 z-30 border-b border-line/60 bg-page/90 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link to="/" aria-label="PICKLE home"><Logo /></Link>
        <ul className="hidden items-center gap-8 md:flex">
          {NAV.map((l) => (
            <li key={l.id}>
              <a
                href={`#${l.id}`}
                aria-current={active === l.id ? 'location' : undefined}
                className="group relative py-2 text-sm font-bold text-muted transition-colors hover:text-text aria-[current]:text-text"
              >
                {l.label}
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 rounded-full bg-accent transition-transform duration-300 ease-snap group-hover:scale-x-100 group-aria-[current]:scale-x-100" />
              </a>
            </li>
          ))}
          <li><Button size="md" to="/profiles">Get started</Button></li>
        </ul>
        <button
          className="relative size-11 rounded-full md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          <span aria-hidden className={`absolute inset-x-3 top-[1.0625rem] h-0.5 rounded-full bg-text transition-transform duration-300 ease-drawer ${open ? 'translate-y-1 rotate-45' : ''}`} />
          <span aria-hidden className={`absolute inset-x-3 top-[1.5625rem] h-0.5 rounded-full bg-text transition-transform duration-300 ease-drawer ${open ? '-translate-y-1 -rotate-45' : ''}`} />
        </button>
      </nav>
      <div id="mobile-menu" inert={!open} className={`grid transition-[grid-template-rows] duration-300 ease-drawer md:hidden ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="overflow-hidden">
          <ul className="flex flex-col gap-1 border-t border-line px-5 pt-3 pb-5">
            {NAV.map((l, i) => (
              <li key={l.id} style={{ transitionDelay: open ? `${80 + i * 50}ms` : '0ms' }} className={`transition-[opacity,transform] duration-300 ease-snap ${open ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'}`}>
                <a href={`#${l.id}`} onClick={() => setOpen(false)} className="flex min-h-12 items-center text-lg font-bold">{l.label}</a>
              </li>
            ))}
            <li style={{ transitionDelay: open ? '180ms' : '0ms' }} className={`mt-2 transition-[opacity,transform] duration-300 ease-snap ${open ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'}`}>
              <Button className="w-full" to="/profiles">Get started</Button>
            </li>
          </ul>
        </div>
      </div>
    </header>
  )
}
const NAV_IDS = NAV.map((l) => l.id)

// --- Hero --------------------------------------------------------------------
function Hero() {
  return (
    <section className="relative mx-auto grid max-w-6xl items-center gap-8 px-5 pt-8 pb-16 sm:gap-12 lg:grid-cols-[1.05fr_1fr] lg:pt-16 lg:pb-24">
      <span aria-hidden className="brand-display pointer-events-none absolute -top-2 left-1/2 -z-10 -translate-x-1/2 text-[34vw] leading-none text-surface lg:text-[22rem]">
        PICKLE
      </span>
      <div>
        <h1 data-animate="hero-heading" className="brand-display text-[clamp(3.75rem,18vw,9.5rem)]">
          <span className="hero-line block" style={at(0)}>Play.</span>
          <span className="hero-line block text-accent" style={at(1)}>Compete.</span>
          <span className="hero-line block" style={at(2)}>Improve.</span>
        </h1>
        <p data-reveal style={at(3)} className="mt-5 max-w-md text-lg text-muted [text-wrap:pretty]">{HERO_LINE}</p>
        <div data-reveal style={at(4)} className="mt-7 flex flex-wrap gap-3">
          <Button to="/profiles">Get started</Button>
          <Button variant="quiet" href="#how">See how it works</Button>
        </div>
      </div>
      <div data-reveal style={at(4)}>
        <HeroArt />
      </div>
    </section>
  )
}

// --- Tagline reveal: words light up one at a time as they scroll into view --
function TaglineReveal() {
  const text = 'Every rally you play turns into a score, a rank, and a rivalry with your friends.'
  const words = text.split(' ')
  const refs = useRef<(HTMLSpanElement | null)[]>([])
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.target.classList.toggle('lit', e.isIntersecting || e.boundingClientRect.top < 0)),
      { rootMargin: '0px 0px -45% 0px' },
    )
    refs.current.forEach((el) => el && io.observe(el))
    return () => io.disconnect()
  }, [])
  return (
    <section className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
      <p className="display max-w-4xl text-[clamp(2rem,7vw,4rem)] [text-wrap:balance]">
        {words.map((w, i) => (
          <span key={i} ref={(el) => { refs.current[i] = el }} className="reveal-word">
            {w}{' '}
          </span>
        ))}
      </p>
    </section>
  )
}

// --- Features: six cards, each with a small working preview -------------------
const FEATURES: { title: string; body: string; preview: () => ReactNode }[] = [
  { title: 'Roulette', body: 'Random or balanced teams. Whoever waited plays next.', preview: () => <RoulettePreview /> },
  { title: 'Teams', body: 'Pick partners yourself or let ratings split them fairly.', preview: () => <TeamsPreview /> },
  { title: 'Live score', body: 'One tap per rally. PICKLE calls the score and the server.', preview: () => <ScorePreview /> },
  { title: 'Result', body: 'The final score lands in everyone’s history at once.', preview: () => <ResultPreview /> },
  { title: 'PickleRank', body: 'Your rating moves after every match you finish.', preview: () => <RankPreview /> },
  { title: 'Rivalry', body: 'Head to head wins against every friend you face.', preview: () => <RivalryPreview /> },
]

function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 border-y border-line bg-surface/40 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-5">
        <h2 id="features-title" data-reveal className={H2}>Every game counts.</h2>
        <p data-reveal className={LEAD}>Six things PICKLE does the moment your group hits the court.</p>
        <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <li
              key={f.title}
              data-reveal
              style={at(i % 3)}
              className="grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-4 rounded-[var(--radius-panel)] border border-line bg-page p-4 transition-[border-color,transform] duration-300 ease-snap sm:p-5 lg:grid-cols-1 lg:content-start [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:border-muted/50"
            >
              <div>
                <h3 className="text-xl font-bold">{f.title}</h3>
                <p className="mt-1 text-[0.9375rem] text-muted [text-wrap:pretty]">{f.body}</p>
              </div>
              <div aria-hidden className="grid h-24 place-items-center overflow-hidden rounded-xl bg-surface p-2 lg:order-first lg:h-36">
                {f.preview()}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function RoulettePreview() {
  const [ref, inView] = useInView<HTMLDivElement>()
  const i = useLoop(6, 420, inView)
  return (
    <div ref={ref} className="grid grid-cols-3 gap-1.5">
      {DEMO.squad.map((p, j) => {
        const lit = j === i || j === (i + 3) % 6
        return (
          <span key={p.name} className={`grid size-8 place-items-center rounded-full text-base transition-[background-color,transform] duration-150 ease-snap lg:size-10 lg:text-lg ${lit ? 'scale-110 bg-ball' : 'bg-raised'}`}>
            {p.avatar}
          </span>
        )
      })}
    </div>
  )
}

function TeamsPreview() {
  return (
    <div className="grid w-full max-w-48 gap-1 text-center text-xs font-extrabold">
      <span className="rounded-lg bg-ball px-2 py-1.5 text-ink">{DEMO.teams.a.names}</span>
      <span className="text-muted">vs</span>
      <span className="rounded-lg bg-raised px-2 py-1.5">{DEMO.teams.b.names}</span>
    </div>
  )
}

function ScorePreview() {
  const [ref, inView] = useInView<HTMLDivElement>()
  const a = 7 + useLoop(4, 2200, inView)
  return (
    <div ref={ref} className="grid grid-cols-2 justify-items-center gap-x-3">
      <span key={a} className="brand-display numeric animate-[pop_260ms_var(--ease-snap)] text-[2.5rem] lg:text-6xl">{a}</span>
      <span className="brand-display numeric text-[2.5rem] text-muted lg:text-6xl">5</span>
      <span className="col-span-2 mt-1 rounded-full bg-ball px-2 py-0.5 text-xs font-extrabold text-ink">{a}-5-1</span>
    </div>
  )
}

function ResultPreview() {
  const [fa, fb] = DEMO.liveMatch.final
  return (
    <div className="text-center text-xs font-extrabold">
      <span className="rounded-full bg-pickle px-2 py-0.5 text-ink">W {fa}–{fb}</span>
      <p className="mt-2">{DEMO.teams.a.names}</p>
      <p className="mt-0.5 text-accent">▲ {DEMO.delta} each</p>
    </div>
  )
}

function RankPreview() {
  return (
    <div className="text-center">
      <CountUp to={DEMO.leaderRating} from={1000} className="brand-display numeric block text-[2.5rem] lg:text-6xl" />
      <span className="text-xs font-extrabold text-accent">▲ {DEMO.delta}</span>
    </div>
  )
}

function RivalryPreview() {
  const r = DEMO.rivalry
  return (
    <div className="w-full text-xs font-extrabold">
      <div className="flex justify-between"><span>{r.a} {r.winsA}</span><span className="text-muted">{r.winsB} {r.b}</span></div>
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-raised">
        <span className="bar-fill rounded-full bg-ball" style={{ width: `${(r.winsA / r.matches) * 100}%` }} />
      </div>
    </div>
  )
}

// --- Live scoring (light section) ---------------------------------------------
function Ticks({ items, tone = 'dark' }: { items: string[]; tone?: 'dark' | 'light' }) {
  return (
    <ul className="mt-6 grid gap-3">
      {items.map((t) => (
        <li key={t} className="flex items-start gap-3 font-semibold">
          <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${tone === 'light' ? 'bg-page text-accent' : 'bg-raised text-accent'}`}>
            <Check className="size-3.5" strokeWidth={3.5} aria-hidden />
          </span>
          {t}
        </li>
      ))}
    </ul>
  )
}

function LiveScoring() {
  const s = DEMO.liveMatch
  const [ref, inView] = useInView<HTMLDivElement>()
  const a = s.scoreA + useLoop(4, 2400, inView)
  return (
    <section aria-labelledby="live-title" className="bg-text py-20 text-page sm:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
        <div data-reveal>
          <h2 id="live-title" className={H2}>Live scoring.</h2>
          <p className="mt-4 max-w-md text-lg text-page/75 [text-wrap:pretty]">
            Two big buttons, one per team. Tap whoever won the rally and PICKLE does the rest.
          </p>
          <Ticks
            tone="light"
            items={['Side outs and the server rotation, handled', 'The 0-0-2 start, so the first fault is a side out', 'The call read out for you, like 4-2-1', 'Undo any rally you tapped by mistake']}
          />
        </div>
        <div ref={ref} data-reveal style={at(1)} aria-hidden className="mx-auto w-full max-w-md rounded-[1.75rem] bg-page p-2.5 text-text">
          <div className="flex items-center justify-between px-3 py-2 text-xs font-extrabold">
            <span>Match {s.number} · Court {s.court}</span>
            <span className="rounded-full bg-ball px-2.5 py-1 text-ink">{s.server} serves</span>
          </div>
          <div className="flex items-center justify-between rounded-[1.25rem] bg-ball px-5 py-3 text-ink">
            <span className="text-xl leading-tight font-bold">{s.teamA[0]}<br />{s.teamA[1]}</span>
            <span key={a} className="brand-display numeric animate-[pop_260ms_var(--ease-snap)] text-[clamp(4.5rem,22vw,6.5rem)]">{a}</span>
          </div>
          <div className="mt-2 flex items-center justify-between rounded-[1.25rem] bg-surface px-5 py-3">
            <span className="text-xl leading-tight font-bold text-muted">{s.teamB[0]}<br />{s.teamB[1]}</span>
            <span className="brand-display numeric text-[clamp(4.5rem,22vw,6.5rem)]">{s.scoreB}</span>
          </div>
          <p className="flex justify-between px-3 pt-3 pb-1 text-sm font-bold">
            <span className="text-muted">Call</span>
            <span className="numeric">{a}-{s.scoreB}-1</span>
          </p>
        </div>
      </div>
    </section>
  )
}

// --- PickleRank ---------------------------------------------------------------
function Rankings() {
  return (
    <section aria-labelledby="ranks-title" className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
      <h2 id="ranks-title" data-reveal className={H2}>Climb the ranks.</h2>
      <p data-reveal className={LEAD}>PickleRank is a rating built from real results. Beat a stronger team and you climb faster.</p>
      <ol className="mt-10 flex flex-col gap-2">
        {DEMO.ranks.map((r, i) => (
          <li key={r.name} data-reveal style={at(i)} className={`grid grid-cols-[1.75rem_2.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-4 py-3 ${i === 0 ? 'bg-ball text-ink' : 'bg-surface'}`}>
            <span className="brand-display numeric text-3xl">{i + 1}</span>
            <span className={`grid size-10 place-items-center rounded-full text-xl ${i === 0 ? 'bg-ink/10' : 'bg-raised'}`}>{r.avatar}</span>
            <span>
              <span className="block font-extrabold">
                {r.name} <span className={`numeric text-sm font-bold ${i === 0 ? 'opacity-70' : 'text-muted'}`}>{r.w}–{r.l}</span>
              </span>
              <span role="img" className="mt-1 flex gap-1" aria-label={`Last five: ${[...r.form].map((f) => (f === 'W' ? 'win' : 'loss')).join(', ')}`}>
                {[...r.form].map((f, j) => (
                  <span key={j} aria-hidden className={`grid size-5 place-items-center rounded text-[0.625rem] font-black ${f === 'W' ? (i === 0 ? 'bg-page text-accent' : 'bg-pickle text-ink') : i === 0 ? 'bg-ink/15' : 'bg-raised text-muted'}`}>{f}</span>
                ))}
              </span>
            </span>
            <CountUp to={r.rating} from={1000} className="brand-display numeric text-4xl" />
          </li>
        ))}
      </ol>
      <dl data-reveal className="mt-6 grid gap-2 sm:grid-cols-3">
        {[
          ['1000', 'where everyone starts'],
          ['More', 'for beating a stronger team'],
          ['One', 'rating for singles and doubles'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line px-4 py-3">
            <dt className="text-2xl font-extrabold text-accent">{k}</dt>
            <dd className="text-[0.9375rem] text-muted">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

// --- Rivalry & partners -------------------------------------------------------
function Rivalry() {
  const r = DEMO.rivalry
  const d = DEMO.duo
  return (
    <section aria-labelledby="story-title" className="mx-auto max-w-6xl px-5 pb-20 sm:pb-24">
      <h2 id="story-title" data-reveal className={H2}>Every game creates a story.</h2>
      <p data-reveal className={LEAD}>Play the same friends week after week and the numbers start talking.</p>
      <div className="mt-10 grid gap-3 md:grid-cols-[1.4fr_1fr]">
        <article data-reveal className="rounded-[var(--radius-panel)] border border-line bg-surface p-5 sm:p-6">
          <p className="inline-flex rounded-full bg-paddle px-2.5 py-1 text-xs font-extrabold text-ink">Rivalry · {r.matches} matches</p>
          <div className="mt-4 flex items-end justify-between">
            <div><p className="display text-3xl sm:text-4xl">{r.a}</p><CountUp to={r.winsA} className="brand-display numeric block text-[clamp(4.5rem,20vw,6rem)] text-accent" /></div>
            <p className="display pb-6 text-2xl text-muted">vs</p>
            <div className="text-right"><p className="display text-3xl sm:text-4xl">{r.b}</p><CountUp to={r.winsB} className="brand-display numeric block text-[clamp(4.5rem,20vw,6rem)]" /></div>
          </div>
          <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${r.a} leads ${r.winsA} to ${r.winsB}`}>
            <span className="bar-fill rounded-full bg-ball" style={{ width: `${(r.winsA / r.matches) * 100}%` }} />
          </div>
          <p className="mt-4 text-sm text-muted">Wins in matches where they played on opposite teams.</p>
        </article>
        <article data-reveal style={at(1)} className="rounded-[var(--radius-panel)] bg-pickle p-5 text-ink sm:p-6">
          <p className="inline-flex rounded-full bg-ink/10 px-2.5 py-1 text-xs font-extrabold text-ink">Best duo</p>
          <p className="display mt-4 text-4xl sm:text-5xl">{d.a} + {d.b}</p>
          <p className="brand-display numeric mt-5 text-7xl">{d.w}–{d.l}</p>
          <p className="mt-3 text-sm font-semibold">Their record on the same team. {Math.round((d.w / (d.w + d.l)) * 100)}% wins together.</p>
        </article>
      </div>
    </section>
  )
}

// --- Spectator: a phone whose score ticks up ------------------------------------
function Spectator() {
  const s = DEMO.spectator
  const [ref, inView] = useInView<HTMLDivElement>()
  const a = s.scoreA + useLoop(5, 2600, inView)
  return (
    <section aria-labelledby="watch-title" className="border-y border-line bg-surface/40 py-20 sm:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 md:grid-cols-2">
        <div data-reveal>
          <h2 id="watch-title" className={H2}>Watch from the sideline.</h2>
          <p className={LEAD}>Sitting out this round? Open the live match and every point shows up as it is scored. One player keeps score, everyone else just watches.</p>
          <Ticks items={['See who is scoring and who is serving', 'Another player can take over scoring if needed']} />
        </div>
        <div ref={ref} data-reveal style={at(1)} aria-hidden className="mx-auto w-64 rounded-[2.5rem] border-[6px] border-raised bg-page p-3 shadow-[0_30px_60px_rgba(0,0,0,0.5)]">
          <div className="flex items-center justify-between px-2 py-2 text-[0.625rem] font-extrabold">
            <span>Match {s.number} · Court {s.court}</span>
            <span className="rounded-full bg-paddle px-2 py-0.5 text-ink"><span className="live-dot">●</span> Live</span>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between rounded-2xl bg-ball px-4 py-5 text-ink">
              <span className="text-sm font-extrabold">{s.teamA[0]}<br />{s.teamA[1]}</span>
              <span key={a} className="brand-display numeric animate-[pop_260ms_var(--ease-snap)] text-7xl">{a}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-surface px-4 py-5">
              <span className="text-sm font-extrabold text-muted">{s.teamB[0]}<br />{s.teamB[1]}</span>
              <span className="brand-display numeric text-7xl">{s.scoreB}</span>
            </div>
          </div>
          <p className="px-2 pt-3 pb-1 text-center text-xs text-muted">You're watching · scored by {s.scorer}</p>
        </div>
      </div>
    </section>
  )
}

// --- Offline: the three sync states light up in turn --------------------------
const SYNC = [
  { icon: CloudOff, label: 'Offline', title: 'Keep scoring', note: 'Every point is saved on this phone.', tone: 'bg-paddle text-ink' },
  { icon: RefreshCw, label: 'Syncing', title: 'Back in range', note: 'Saved points upload in the order they were played.', tone: 'bg-raised text-accent' },
  { icon: Check, label: 'All synced', title: 'Everyone sees it', note: 'Results and ratings update for the whole group.', tone: 'bg-ball text-ink' },
]

function Offline() {
  const [ref, inView] = useInView<HTMLUListElement>()
  const k = useLoop(3, 1900, inView)
  return (
    <section aria-labelledby="offline-title" className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
      <h2 id="offline-title" data-reveal className={H2}>Play without worry.</h2>
      <p data-reveal className={LEAD}>No signal at the courts? Keep scoring. Points save on your phone first and upload when you are back online.</p>
      <ul ref={ref} className="mt-10 grid gap-3 sm:grid-cols-3">
        {SYNC.map(({ icon: Icon, label, title, note, tone }, i) => (
          <li key={label} data-reveal style={at(i)} className={`rounded-[var(--radius-panel)] border p-5 transition-[border-color] duration-500 ease-snap ${k === i ? 'border-accent' : 'border-line'}`}>
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-extrabold ${tone}`}>
              <Icon className={`size-4 ${label === 'Syncing' && k === i ? 'animate-spin [animation-duration:1.2s]' : ''}`} aria-hidden /> {label}
            </span>
            <h3 className="mt-4 text-lg font-bold">{title}</h3>
            <p className="mt-1 text-muted">{note}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

// --- FAQ ----------------------------------------------------------------------
function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 mx-auto max-w-3xl px-5 py-20 sm:py-24">
      <h2 id="faq-title" data-reveal className={H2}>Questions.</h2>
      <div className="mt-8 border-t border-line">
        {FAQ.map((f, i) => (
          <details key={f.q} data-reveal style={at(i)} className="faq group border-b border-line">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[1.0625rem] font-bold [&::-webkit-details-marker]:hidden">
              {f.q}
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-raised text-accent transition-transform duration-300 ease-snap group-open:rotate-45">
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

// --- Final CTA + footer --------------------------------------------------------
function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="border-t border-line bg-surface/40">
      <div className="mx-auto max-w-6xl px-5 py-24 text-center sm:py-28">
        <svg aria-hidden viewBox="0 0 100 100" className="hero-ball mx-auto mb-6 size-16">
          <circle cx="50" cy="50" r="48" fill="#CFF26B" />
          <g fill="#8fb43a"><circle cx="34" cy="30" r="6" /><circle cx="62" cy="24" r="6" /><circle cx="72" cy="52" r="6" /><circle cx="50" cy="70" r="6" /><circle cx="26" cy="58" r="6" /><circle cx="50" cy="46" r="5" /></g>
        </svg>
        <h2 id="cta-title" data-reveal className="display text-[clamp(2.75rem,11vw,5.5rem)]">Ready to pickle?</h2>
        <p data-reveal className="mx-auto mt-4 max-w-md text-lg text-muted [text-wrap:pretty]">Your next match is waiting. Grab your group's invite link and jump in.</p>
        <div data-reveal className="mt-8">
          <Button className="px-8" to="/profiles">Get started</Button>
        </div>
      </div>
    </section>
  )
}

function Footer() {
  const link = 'inline-flex min-h-10 items-center font-semibold text-text transition-colors hover:text-accent'
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 pt-12 pb-10">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-[2fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Logo className="text-2xl text-text" />
            <p className="mt-3 max-w-xs text-muted">Play. Compete. Improve. A pickleball companion for your group of friends.</p>
          </div>
          <nav aria-label="Explore">
            <h2 className="text-sm font-bold text-muted">Explore</h2>
            <ul className="mt-3 grid gap-1">
              <li><a className={link} href="#how">How it works</a></li>
              <li><a className={link} href="#features">Features</a></li>
              <li><Link className={link} to="/profiles">Get started</Link></li>
            </ul>
          </nav>
          <nav aria-label="Help">
            <h2 className="text-sm font-bold text-muted">Help</h2>
            <ul className="mt-3 grid gap-1">
              <li><Link className={link} to="/alerts">Turn alerts guide</Link></li>
              <li><a className={link} href="#faq">Questions</a></li>
            </ul>
          </nav>
        </div>
        <p className="mt-10 border-t border-line pt-6 text-sm text-muted">© {new Date().getFullYear()} PICKLE · Built for one group of friends.</p>
      </div>
    </footer>
  )
}
