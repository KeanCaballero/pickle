/**
 * Hero composition: top-down court, paddle, ball, a live score card that ticks,
 * and a PickleRank card that counts up. Pure CSS/SVG, local assets only.
 * Mobile: a short, wide strip so the buttons and the art share the first screen.
 * Desktop: the tall 4:5 picture beside the headline.
 */
import { DEMO } from './demo'
import { CountUp, useInView, useLoop } from './motion'

export function HeroArt() {
  return (
    <div className="relative mx-auto h-[17rem] w-full max-w-[30rem] select-none sm:h-[22rem] lg:aspect-[4/5] lg:h-auto" aria-hidden>
      <Court />
      <Paddle />
      <Ball />
      <RankCard />
      <ScoreCard />
      <AvatarStack />
    </div>
  )
}

function Court() {
  return (
    <svg data-animate="hero-court" viewBox="0 0 400 500" preserveAspectRatio="none" className="absolute inset-[3%_16%_2%_12%] h-[95%] w-[72%] -rotate-6">
      <rect x="0" y="0" width="400" height="500" rx="18" fill="#1f3b22" />
      <rect x="30" y="30" width="340" height="440" fill="#2a5a2c" />
      <g stroke="#F4F1E8" strokeWidth="5" fill="none" opacity="0.9">
        <rect x="30" y="30" width="340" height="440" />
        <line x1="12" y1="250" x2="388" y2="250" strokeWidth="7" stroke="#111311" />
        <line x1="30" y1="190" x2="370" y2="190" />
        <line x1="30" y1="310" x2="370" y2="310" />
        <line x1="200" y1="30" x2="200" y2="190" />
        <line x1="200" y1="310" x2="200" y2="470" />
      </g>
      <rect x="30" y="190" width="340" height="120" fill="#CFF26B" opacity="0.08" />
    </svg>
  )
}

function Paddle() {
  return (
    <svg data-animate="hero-paddle" viewBox="0 0 120 200" className="absolute top-0 right-[6%] w-[17%] rotate-[24deg] drop-shadow-[0_18px_24px_rgba(0,0,0,0.45)] lg:top-[3%] lg:w-[22%]">
      <rect x="10" y="0" width="100" height="128" rx="44" fill="#FF7A2F" />
      <rect x="22" y="12" width="76" height="104" rx="34" fill="none" stroke="#111311" strokeOpacity="0.18" strokeWidth="4" />
      <rect x="48" y="120" width="24" height="76" rx="9" fill="#111311" />
      <rect x="48" y="138" width="24" height="5" fill="#2C302C" />
      <rect x="48" y="152" width="24" height="5" fill="#2C302C" />
      <rect x="48" y="166" width="24" height="5" fill="#2C302C" />
    </svg>
  )
}

function Ball() {
  return (
    <svg data-animate="hero-ball" viewBox="0 0 100 100" className="hero-ball absolute top-[22%] left-[44%] w-[14%] drop-shadow-[0_14px_18px_rgba(0,0,0,0.5)] lg:top-[30%] lg:w-[17%]">
      <circle cx="50" cy="50" r="48" fill="#CFF26B" />
      <g fill="#8fb43a">
        <circle cx="34" cy="30" r="6" />
        <circle cx="62" cy="24" r="6" />
        <circle cx="72" cy="52" r="6" />
        <circle cx="50" cy="70" r="6" />
        <circle cx="26" cy="58" r="6" />
        <circle cx="50" cy="46" r="5" />
      </g>
    </svg>
  )
}

/** The serving team scores a point every few seconds, from 6 up to 10, then starts over. */
function ScoreCard() {
  const m = DEMO.heroMatch
  const [ref, inView] = useInView<HTMLDivElement>()
  const a = m.scoreA + useLoop(5, 2400, inView)
  return (
    <div ref={ref} data-ui data-animate="hero-score" className="absolute bottom-0 left-0 w-[62%] max-w-[16rem] rounded-2xl bg-text p-3.5 text-page lg:bottom-[12%] lg:w-[64%] lg:max-w-none lg:p-4">
      <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
        <span>Match {m.number} · Court {m.court}</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-paddle px-2 py-0.5 text-ink"><span className="live-dot">●</span> Live</span>
      </div>
      <div className="mt-1.5 grid grid-cols-[1fr_auto] items-center gap-x-3">
        <span className="truncate text-sm font-extrabold">{m.teamA}</span>
        <span key={a} className="brand-display numeric animate-[pop_240ms_var(--ease-snap)] text-[2.75rem] lg:text-5xl">{a}</span>
        <span className="truncate text-sm font-bold opacity-75">{m.teamB}</span>
        <span className="brand-display numeric text-[2.75rem] opacity-40 lg:text-5xl">{m.scoreB}</span>
      </div>
    </div>
  )
}

function RankCard() {
  return (
    <div data-ui data-animate="hero-rank" className="absolute right-0 bottom-[46%] w-[42%] max-w-[11rem] rounded-2xl bg-surface p-3 lg:bottom-auto lg:top-[30%] lg:w-[44%] lg:max-w-none lg:p-4">
      <p className="text-xs font-extrabold text-muted">PickleRank</p>
      <p className="mt-0.5 flex items-baseline gap-2">
        <CountUp to={DEMO.leaderRating} from={1000} className="brand-display numeric text-[2.5rem] text-text lg:text-5xl" />
        <span className="text-xs font-extrabold text-accent">▲ {DEMO.delta}</span>
      </p>
      <div className="mt-1.5 flex gap-1">
        {['W', 'W', 'L', 'W'].map((r, i) => (
          <span key={i} className={`grid size-5 place-items-center rounded text-xs font-black ${r === 'W' ? 'bg-pickle text-ink' : 'bg-raised text-muted'}`}>
            {r}
          </span>
        ))}
      </div>
    </div>
  )
}

function AvatarStack() {
  return (
    <div data-ui data-animate="hero-avatars" className="absolute right-[4%] bottom-[2%] hidden -space-x-2.5 lg:flex">
      {DEMO.ranks.map((r, i) => (
        <span
          key={r.name}
          className={`pk-avatar-chip relative grid size-11 place-items-center rounded-full border-2 border-page text-sm font-extrabold ${
            i === 0 ? 'bg-ball text-ink' : 'bg-raised text-text'
          }`}
        >
          {r.avatar}
        </span>
      ))}
    </div>
  )
}
