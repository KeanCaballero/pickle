import { CloudOff, Menu, RefreshCw, Check, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '../components/Logo'
import { DEMO } from './landing/demo'
import { HeroArt } from './landing/HeroArt'

/** Public landing page. All names/numbers come from ./landing/demo (marketing only). */
export function LandingPage() {
  return (
    <div className="overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ball focus:px-4 focus:py-2 focus:text-ink">
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <Hero />
        <TaglineReveal />
        <ProductLoop />
        <LiveScoring />
        <Rankings />
        <Rivalry />
        <Spectator />
        <Offline />
        <HowItWorks />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}

// --- 1. Navbar --------------------------------------------------------------
function Navbar() {
  const [open, setOpen] = useState(false)
  const links = [
    { href: '#how', label: 'How it works' },
    { href: '#features', label: 'Features' },
  ]
  return (
    <header className="sticky top-0 z-30 border-b border-line/60 bg-court/90 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link to="/" aria-label="PICKLE home"><Logo /></Link>
        <ul className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <li key={l.href}><a href={l.href} className="text-sm font-bold uppercase text-muted hover:text-chalk">{l.label}</a></li>
          ))}
          <li><Link to="/profiles" className="btn btn-primary min-h-10 text-sm">Get started</Link></li>
        </ul>
        <button className="grid size-11 place-items-center rounded-full md:hidden" aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen((o) => !o)}>
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </nav>
      {open && (
        <ul id="mobile-menu" className="flex flex-col gap-1 border-t border-line px-5 pt-3 pb-5 md:hidden">
          {links.map((l) => (
            <li key={l.href}><a href={l.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center text-lg font-bold uppercase">{l.label}</a></li>
          ))}
          <li className="mt-2"><Link to="/profiles" className="btn btn-primary w-full">Get started</Link></li>
        </ul>
      )}
    </header>
  )
}

// --- 2. Hero ----------------------------------------------------------------
function Hero() {
  return (
    <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pt-10 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
      {/* oversized background wordmark */}
      <span aria-hidden className="brand-display pointer-events-none absolute -top-2 left-1/2 -z-10 -translate-x-1/2 text-[34vw] leading-none text-surface lg:text-[22rem]">
        PICKLE
      </span>
      <div>
        <h1 data-animate="hero-heading" className="brand-display text-[clamp(4.5rem,21vw,9.5rem)]">
          <span className="block">Play.</span>
          <span className="block text-accent">Compete.</span>
          <span className="block">Improve.</span>
        </h1>
        <p className="mt-6 max-w-md text-lg text-muted [text-wrap:pretty]">
          A social pickleball companion for your games, rankings, rivalries, and friends.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/profiles" className="btn btn-primary">Get started</Link>
          <a href="#how" className="btn btn-ghost">See how it works</a>
        </div>
      </div>
      <HeroArt />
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
    <section className="mx-auto max-w-6xl px-5 py-24">
      <p className="brand-display max-w-4xl text-[clamp(2.75rem,9vw,6rem)] leading-[0.95] [text-wrap:balance]">
        {words.map((w, i) => (
          <span key={i} ref={(el) => { refs.current[i] = el }} className="reveal-word">
            {w}{' '}
          </span>
        ))}
      </p>
    </section>
  )
}

// --- 3. Product loop --------------------------------------------------------
const LOOP: { title: string; body: ReactNode }[] = [
  { title: 'Roulette', body: <MiniChips items={['🦊', '🌊', '🐻', '⚡', '🐸', '🦅']} /> },
  { title: 'Teams', body: <p className="font-extrabold">KEAN + MARIEL<br /><span className="text-muted">vs</span><br />MARK + JAY</p> },
  { title: 'Live score', body: <p className="brand-display numeric text-5xl">11<span className="text-muted">–</span>9</p> },
  { title: 'Result', body: <p className="font-extrabold"><span className="rounded bg-pickle px-1.5 text-ink">W</span> KEAN + MARIEL</p> },
  { title: 'PickleRank', body: <p className="brand-display numeric text-5xl">1128 <span className="text-base text-accent">▲16</span></p> },
  { title: 'Rivalry', body: <p className="font-extrabold">KEAN 7 – 5 MARIEL</p> },
]
function MiniChips({ items }: { items: string[] }) {
  return <div className="flex flex-wrap gap-1.5">{items.map((a) => <span key={a} className="grid size-9 place-items-center rounded-full bg-raised text-lg">{a}</span>)}</div>
}

function ProductLoop() {
  return (
    <section id="features" className="scroll-mt-20 border-y border-line bg-surface/40 py-20">
      <div className="mx-auto max-w-6xl px-5">
        <h2 className="brand-display text-[clamp(3rem,11vw,6rem)]">Every game counts.</h2>
        <p className="mt-4 max-w-md text-muted">Spin up teams, score the rallies, and watch the result flow straight into ranks and rivalries.</p>
        <ol className="mt-10 grid snap-x snap-mandatory auto-cols-[72%] grid-flow-col gap-3 overflow-x-auto pb-4 sm:auto-cols-[40%] lg:grid-flow-row lg:grid-cols-3 lg:overflow-visible">
          {LOOP.map((s, i) => (
            <li key={s.title} className="flex min-h-48 snap-start flex-col justify-between rounded-[var(--radius-panel)] border border-line bg-court p-4">
              <span className="text-xs font-extrabold text-muted"><span className="text-accent">{i + 1}</span> · {s.title.toUpperCase()}</span>
              <div className="mt-4">{s.body}</div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

// --- 4. Live scoring (light section) ----------------------------------------
function LiveScoring() {
  const s = DEMO.liveMatch
  return (
    <section className="bg-chalk py-24 text-court">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
        <div>
          <h2 className="brand-display text-[clamp(3rem,11vw,6rem)]">Live scoring.</h2>
          <p className="mt-4 max-w-md text-lg [text-wrap:pretty]">
            Two huge buttons, one per team. PICKLE tracks side-outs, the server rotation and the 0-0-2 start so you can just play.
          </p>
        </div>
        <div className="rounded-[1.75rem] bg-court p-3 text-chalk">
          <div className="flex items-center justify-between px-3 py-2 text-xs font-extrabold">
            <span>MATCH {s.number}</span>
            <span className="rounded-full bg-ball px-2.5 py-1 text-ink">GAME COMPLETE</span>
          </div>
          <div className="flex items-center justify-between rounded-[1.25rem] bg-ball px-5 py-4 text-ink">
            <span className="brand-display text-3xl">{s.teamA}</span>
            <span className="brand-display numeric text-[7rem] leading-[0.8]">{s.scoreA}</span>
          </div>
          <div className="mt-2 flex items-center justify-between rounded-[1.25rem] bg-surface px-5 py-4">
            <span className="brand-display text-3xl text-muted">{s.teamB}</span>
            <span className="brand-display numeric text-[7rem] leading-[0.8]">{s.scoreB}</span>
          </div>
          <p className="px-3 pt-3 pb-1 text-sm font-bold"><span className="text-muted">SERVER</span> {s.server} (2)</p>
        </div>
      </div>
    </section>
  )
}

// --- 5. PickleRank ----------------------------------------------------------
function Rankings() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-24">
      <h2 className="brand-display text-[clamp(3rem,11vw,6rem)]">Climb the ranks.</h2>
      <p className="mt-4 max-w-md text-muted">PickleRank rates every player from real results. Beat stronger teams, climb faster.</p>
      <ol className="mt-10 flex flex-col gap-2">
        {DEMO.ranks.map((r, i) => (
          <li key={r.name} className={`grid grid-cols-[2rem_auto_1fr_auto] items-center gap-3 rounded-2xl px-4 py-3 sm:grid-cols-[2.5rem_auto_1fr_auto_auto] ${i === 0 ? 'bg-ball text-ink' : 'bg-surface'}`}>
            <span className="brand-display numeric text-3xl">{i + 1}</span>
            <span className="grid size-10 place-items-center rounded-full bg-court/10 text-xl">{r.avatar}</span>
            <span>
              <span className="block font-extrabold">{r.name}</span>
              <span className={`numeric text-sm ${i === 0 ? 'opacity-70' : 'text-muted'}`}>{r.w}–{r.l}</span>
            </span>
            <span className="hidden gap-1 sm:flex">
              {[...r.form].map((f, j) => (
                <span key={j} className={`grid size-6 place-items-center rounded text-xs font-black ${f === 'W' ? (i === 0 ? 'bg-court text-accent' : 'bg-pickle text-ink') : i === 0 ? 'bg-court/15' : 'bg-raised text-muted'}`}>{f}</span>
              ))}
            </span>
            <span className="brand-display numeric text-4xl">{r.rating}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

// --- 6. Rivalry & partners --------------------------------------------------
function Rivalry() {
  const r = DEMO.rivalry
  const d = DEMO.duo
  return (
    <section className="mx-auto max-w-6xl px-5 pb-24">
      <h2 className="brand-display text-[clamp(3rem,11vw,6rem)]">Every game creates a story.</h2>
      <div className="mt-10 grid gap-3 md:grid-cols-[1.4fr_1fr]">
        <article className="rounded-[var(--radius-panel)] border border-line bg-surface p-6">
          <p className="text-xs font-extrabold text-live">RIVALRY · {r.matches} MATCHES</p>
          <div className="mt-4 flex items-end justify-between">
            <div><p className="brand-display text-4xl">{r.a}</p><p className="brand-display numeric text-8xl text-accent">{r.winsA}</p></div>
            <p className="brand-display pb-6 text-3xl text-muted">vs</p>
            <div className="text-right"><p className="brand-display text-4xl">{r.b}</p><p className="brand-display numeric text-8xl">{r.winsB}</p></div>
          </div>
          <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${r.a} leads ${r.winsA} to ${r.winsB}`}>
            <span className="bg-ball" style={{ width: `${(r.winsA / r.matches) * 100}%` }} />
          </div>
        </article>
        <article className="rounded-[var(--radius-panel)] bg-pickle p-6 text-ink">
          <p className="text-xs font-extrabold">BEST DUO</p>
          <p className="brand-display mt-4 text-5xl">{d.a} + {d.b}</p>
          <p className="brand-display numeric mt-6 text-7xl">{d.w}–{d.l}</p>
          <p className="mt-1 font-bold">{Math.round((d.w / (d.w + d.l)) * 100)}% together</p>
        </article>
      </div>
    </section>
  )
}

// --- 7. Spectator: a phone whose score ticks up ------------------------------
function Spectator() {
  const [score, setScore] = useState({ a: 6, b: 4 })
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setScore((s) => (s.a >= 10 ? { a: 6, b: 4 } : { ...s, a: s.a + 1 })), 2600)
    return () => clearInterval(t)
  }, [])
  return (
    <section className="border-y border-line bg-surface/40 py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 md:grid-cols-2">
        <div>
          <h2 className="brand-display text-[clamp(3rem,11vw,6rem)]">Watch from the sideline.</h2>
          <p className="mt-4 max-w-md text-muted">Sitting out this round? Open any live match and follow every point as it happens.</p>
        </div>
        <div className="mx-auto w-64 rounded-[2.5rem] border-[6px] border-raised bg-court p-3 shadow-[0_30px_60px_rgba(0,0,0,0.5)]">
          <div className="flex items-center justify-between px-2 py-2 text-[0.625rem] font-extrabold">
            <span>MATCH #026 · COURT 2</span>
            <span className="rounded-full bg-paddle px-2 py-0.5 text-ink">● LIVE</span>
          </div>
          <div aria-live="off" className="flex flex-col gap-2">
            <div className="flex items-center justify-between rounded-2xl bg-ball px-4 py-5 text-ink">
              <span className="text-sm font-extrabold">JAY<br />SAM</span>
              <span key={score.a} className="brand-display numeric animate-[pop_240ms_ease-out] text-7xl">{score.a}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-surface px-4 py-5">
              <span className="text-sm font-extrabold text-muted">RIO<br />NINA</span>
              <span className="brand-display numeric text-7xl">{score.b}</span>
            </div>
          </div>
          <p className="px-2 pt-3 pb-1 text-center text-xs text-muted">You're watching · scored by Jay</p>
        </div>
      </div>
    </section>
  )
}

// --- 8. Offline -------------------------------------------------------------
function Offline() {
  const states = [
    { icon: CloudOff, label: 'Offline', note: 'Saved on this device', tone: 'bg-paddle text-ink' },
    { icon: RefreshCw, label: 'Syncing', note: '3 points uploading', tone: 'bg-raised text-accent' },
    { icon: Check, label: 'All synced', note: 'Everyone sees the result', tone: 'bg-ball text-ink' },
  ]
  return (
    <section className="mx-auto max-w-6xl px-5 py-24">
      <h2 className="brand-display text-[clamp(3rem,11vw,6rem)]">Play without worry.</h2>
      <p className="mt-4 max-w-md text-muted">No signal at the courts? Keep scoring. Every point is saved on your phone and syncs when you're back online.</p>
      <ul className="mt-10 grid gap-3 sm:grid-cols-3">
        {states.map(({ icon: Icon, label, note, tone }) => (
          <li key={label} className="rounded-[var(--radius-panel)] border border-line p-5">
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-extrabold uppercase ${tone}`}>
              <Icon className="size-4" aria-hidden /> {label}
            </span>
            <p className="mt-4 text-muted">{note}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

// --- 9. How it works --------------------------------------------------------
function HowItWorks() {
  const steps = ['Select your friends', 'Build your teams', 'Play the match', 'Watch your ranking change']
  return (
    <section id="how" className="scroll-mt-20 bg-chalk py-24 text-court">
      <div className="mx-auto max-w-6xl px-5">
        <h2 className="brand-display text-[clamp(3rem,11vw,6rem)]">How it works.</h2>
        <ol className="mt-12 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s} className="border-t-[3px] border-court pt-4">
              <span className="brand-display numeric text-6xl text-win">0{i + 1}</span>
              <p className="brand-display mt-3 text-3xl">{s}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

// --- 10. Final CTA + 11. Footer --------------------------------------------
function FinalCta() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-28 text-center">
      <h2 className="brand-display text-[clamp(4rem,16vw,9rem)]">Ready to pickle?</h2>
      <p className="mt-4 text-lg text-muted">Your next match is waiting.</p>
      <Link to="/profiles" className="btn btn-primary mt-8 min-h-14 px-8 text-base">Get started</Link>
    </section>
  )
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <Logo className="text-xl text-chalk" />
        <p>Play. Compete. Improve. Built for one group of friends.</p>
        <Link to="/alerts" className="font-bold text-chalk underline underline-offset-4">Turn alerts guide</Link>
      </div>
    </footer>
  )
}
