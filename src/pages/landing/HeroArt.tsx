/**
 * Hero composition: top-down court, paddle, ball, floating live-score card,
 * PickleRank preview and avatars. Pure CSS/SVG, local assets only.
 * Each piece carries a data-animate hook so GSAP / Framer Motion can take
 * over later without restructuring.
 */
import { DEMO } from './demo'

export function HeroArt() {
  return (
    <div className="relative mx-auto aspect-[4/5] w-full max-w-[30rem] select-none" aria-hidden>
      <Court />
      <Paddle />
      <Ball />
      <ScoreCard />
      <RankCard />
      <AvatarStack />
    </div>
  )
}

function Court() {
  return (
    <svg data-animate="hero-court" viewBox="0 0 400 500" className="absolute inset-[6%_8%_4%_10%] h-auto w-[82%] -rotate-6">
      <rect x="0" y="0" width="400" height="500" rx="18" fill="#1f3b22" />
      <rect x="30" y="30" width="340" height="440" fill="#2a5a2c" />
      <g stroke="#F4F1E8" strokeWidth="5" fill="none" opacity="0.9">
        <rect x="30" y="30" width="340" height="440" />
        {/* net */}
        <line x1="12" y1="250" x2="388" y2="250" strokeWidth="7" stroke="#111311" />
        {/* kitchen lines */}
        <line x1="30" y1="190" x2="370" y2="190" />
        <line x1="30" y1="310" x2="370" y2="310" />
        {/* centre lines */}
        <line x1="200" y1="30" x2="200" y2="190" />
        <line x1="200" y1="310" x2="200" y2="470" />
      </g>
      <rect x="30" y="190" width="340" height="120" fill="#CFF26B" opacity="0.08" />
    </svg>
  )
}

function Paddle() {
  return (
    <svg data-animate="hero-paddle" viewBox="0 0 120 200" className="absolute top-[4%] right-[2%] w-[24%] rotate-[24deg] drop-shadow-[0_18px_24px_rgba(0,0,0,0.45)]">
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
    <svg data-animate="hero-ball" viewBox="0 0 100 100" className="hero-ball absolute top-[30%] left-[44%] w-[17%] drop-shadow-[0_14px_18px_rgba(0,0,0,0.5)]">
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

function ScoreCard() {
  const s = DEMO.liveMatch
  return (
    <div data-animate="hero-score" className="absolute bottom-[14%] -left-[2%] w-[64%] rounded-2xl bg-chalk p-4 text-court shadow-[0_24px_48px_rgba(0,0,0,0.45)]">
      <div className="flex items-center justify-between text-[0.625rem] font-extrabold">
        <span>MATCH {s.number}</span>
        <span className="rounded-full bg-court px-2 py-0.5 text-accent">GAME COMPLETE</span>
      </div>
      <div className="mt-2 grid grid-cols-[1fr_auto] items-center gap-x-3">
        <span className="truncate text-sm font-extrabold">{s.teamA}</span>
        <span className="brand-display numeric text-5xl">{s.scoreA}</span>
        <span className="truncate text-sm font-bold opacity-55">{s.teamB}</span>
        <span className="brand-display numeric text-5xl opacity-40">{s.scoreB}</span>
      </div>
    </div>
  )
}

function RankCard() {
  return (
    <div data-animate="hero-rank" className="absolute top-[9%] left-0 w-[44%] rounded-2xl border border-line bg-surface p-4 shadow-[0_24px_48px_rgba(0,0,0,0.4)]">
      <p className="text-[0.625rem] font-extrabold text-muted">PICKLERANK</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span data-animate="hero-rank-counter" className="brand-display numeric text-5xl text-chalk">1128</span>
        <span className="text-xs font-extrabold text-accent">▲ 16</span>
      </p>
      <div className="mt-2 flex gap-1">
        {['W', 'W', 'L', 'W'].map((r, i) => (
          <span key={i} className={`grid size-5 place-items-center rounded text-[0.625rem] font-black ${r === 'W' ? 'bg-pickle text-ink' : 'bg-raised text-muted'}`}>
            {r}
          </span>
        ))}
      </div>
    </div>
  )
}

function AvatarStack() {
  return (
    <div data-animate="hero-avatars" className="absolute right-[4%] bottom-[3%] flex -space-x-3">
      {['🦊', '🌊', '🐻', '⚡'].map((a) => (
        <span key={a} className="grid size-11 place-items-center rounded-full border-2 border-court bg-raised text-xl">
          {a}
        </span>
      ))}
    </div>
  )
}
