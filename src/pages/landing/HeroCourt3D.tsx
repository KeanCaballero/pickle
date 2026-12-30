/**
 * Elevated 3D-parallax flagship hero preserving the iconic original PICKLE
 * composition (tilted top-down green court, sculpted orange paddle, glossy
 * perforated pickleball, floating Match Live & PickleRank cards, avatar stack).
 *
 * Uses CSS 3D perspective + multi-layer Z-depth parallax driven by gsap.quickTo
 * (GPU transforms only, zero React setState in RAF) plus SVG chalk-line draw-in
 * and full prefers-reduced-motion support.
 */
import gsap from 'gsap'
import { useEffect, useRef, type RefObject } from 'react'
import { DEMO } from './demo'
import { HeroArt } from './HeroArt'
import { NumberTicker } from './MagicAccents'
import { reducedMotion, useInView, useLoop } from './motion'

export interface HeroCourt3DProps {
  pointerRef: RefObject<{ x: number; y: number }>
  scrollRef: RefObject<number>
}

export function HeroCourt3D({ pointerRef, scrollRef }: HeroCourt3DProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const planeRef = useRef<HTMLDivElement>(null)
  const paddleRef = useRef<HTMLDivElement>(null)
  const ballRef = useRef<HTMLDivElement>(null)
  const ballShadowRef = useRef<HTMLDivElement>(null)
  const scoreRef = useRef<HTMLDivElement>(null)
  const rankRef = useRef<HTMLDivElement>(null)
  const avatarsRef = useRef<HTMLDivElement>(null)

  const reduced = reducedMotion()

  useEffect(() => {
    if (reduced) return
    const stage = stageRef.current
    const plane = planeRef.current
    if (!stage || !plane) return

    const ctx = gsap.context(() => {
      // 1. Crisp kinetic entrance: court chalk lines draw in, paddle & ball settle, HUDs pop up
      const lines = stage.querySelectorAll<SVGGeometryElement>('[data-court-line]')
      lines.forEach((line) => {
        const len = typeof line.getTotalLength === 'function' ? line.getTotalLength() : 400
        gsap.set(line, { strokeDasharray: len, strokeDashoffset: len })
      })

      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      tl.fromTo(
        plane,
        { opacity: 0, scale: 0.94, rotateX: 8, rotateY: -8 },
        { opacity: 1, scale: 1, rotateX: 0, rotateY: 0, duration: 0.75 },
      )
      if (lines.length) {
        tl.to(lines, { strokeDashoffset: 0, duration: 0.8, stagger: 0.05, ease: 'power2.out' }, '-=0.55')
      }
      if (paddleRef.current) {
        tl.fromTo(
          paddleRef.current,
          { opacity: 0, y: -22, rotate: 12, scale: 0.9 },
          { opacity: 1, y: 0, rotate: 0, scale: 1, duration: 0.65, ease: 'back.out(1.4)' },
          '-=0.6',
        )
      }
      if (ballRef.current) {
        tl.fromTo(
          ballRef.current,
          { opacity: 0, y: -28, scale: 0.75 },
          { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: 'back.out(1.7)' },
          '-=0.5',
        )
      }
      const hudNodes = [rankRef.current, scoreRef.current, avatarsRef.current].filter(Boolean)
      if (hudNodes.length) {
        tl.fromTo(
          hudNodes,
          { opacity: 0, y: 20, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 0.55, stagger: 0.09, ease: 'power3.out' },
          '-=0.45',
        )
      }

      // 2. Subtle ambient hover float on the ball + synchronized ground shadow
      if (ballRef.current) {
        gsap.to(ballRef.current, {
          y: -9,
          duration: 2.2,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        })
      }
      if (ballShadowRef.current) {
        gsap.to(ballShadowRef.current, {
          scale: 0.82,
          opacity: 0.32,
          duration: 2.2,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        })
      }
      if (paddleRef.current) {
        gsap.to(paddleRef.current, {
          y: -5,
          rotation: 2.5,
          duration: 2.8,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        })
      }
    }, stage)

    // 3. Smooth multi-layer 3D parallax driven by pointerRef + scrollRef (zero setState)
    const setPlaneRx = gsap.quickTo(plane, 'rotateX', { duration: 0.45, ease: 'power3.out' })
    const setPlaneRy = gsap.quickTo(plane, 'rotateY', { duration: 0.45, ease: 'power3.out' })
    const setPaddleX = paddleRef.current ? gsap.quickTo(paddleRef.current, 'x', { duration: 0.5, ease: 'power3.out' }) : null
    const setPaddleY = paddleRef.current ? gsap.quickTo(paddleRef.current, 'y', { duration: 0.5, ease: 'power3.out' }) : null
    const setBallX = ballRef.current ? gsap.quickTo(ballRef.current, 'x', { duration: 0.4, ease: 'power3.out' }) : null
    const setRankX = rankRef.current ? gsap.quickTo(rankRef.current, 'x', { duration: 0.45, ease: 'power3.out' }) : null
    const setRankY = rankRef.current ? gsap.quickTo(rankRef.current, 'y', { duration: 0.45, ease: 'power3.out' }) : null
    const setScoreX = scoreRef.current ? gsap.quickTo(scoreRef.current, 'x', { duration: 0.4, ease: 'power3.out' }) : null
    const setScoreY = scoreRef.current ? gsap.quickTo(scoreRef.current, 'y', { duration: 0.4, ease: 'power3.out' }) : null

    let visible = true
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            visible = entries.some((e) => e.isIntersecting)
          })
        : null
    io?.observe(stage)

    const onTick = () => {
      if (!visible) return
      const { x, y } = pointerRef.current
      const s = scrollRef.current
      setPlaneRx(y * 7 - s * 4)
      setPlaneRy(x * 8)
      setPaddleX?.(x * 10)
      setPaddleY?.(-y * 8)
      setBallX?.(x * 16)
      setRankX?.(x * 14)
      setRankY?.(-y * 10)
      setScoreX?.(x * 18)
      setScoreY?.(-y * 12)
    }
    gsap.ticker.add(onTick)

    return () => {
      gsap.ticker.remove(onTick)
      io?.disconnect()
      ctx.revert()
    }
  }, [reduced, pointerRef, scrollRef])

  if (reduced) return <HeroArt />

  return (
    <div
      ref={stageRef}
      className="relative mx-auto h-[17rem] w-full max-w-[30rem] select-none [perspective:1100px] sm:h-[22rem] lg:aspect-[4/5] lg:h-auto"
      aria-hidden
    >
      <div
        ref={planeRef}
        className="relative h-full w-full [transform-style:preserve-3d]"
      >
        {/* Soft court ambient glow behind the tilted court */}
        <div className="pointer-events-none absolute inset-[8%_14%_6%_12%] -z-10 -rotate-6 rounded-[2rem] bg-ball/12 blur-2xl" />

        <ElevatedCourt />

        {/* Dynamic ground shadow under the hovering pickleball */}
        <div
          ref={ballShadowRef}
          className="pointer-events-none absolute top-[35%] left-[45%] h-[4.5%] w-[13%] rounded-full bg-ink/55 blur-md lg:top-[44%] lg:w-[16%]"
        />

        <div
          ref={paddleRef}
          className="pointer-events-none absolute top-[-2%] right-[5%] w-[19%] lg:top-[1%] lg:w-[24%]"
          style={{ transform: 'translateZ(26px)' }}
        >
          <SculptedPaddle />
        </div>

        <div
          ref={ballRef}
          className="pointer-events-none absolute top-[20%] left-[43%] w-[15%] lg:top-[28%] lg:w-[18%]"
          style={{ transform: 'translateZ(42px)' }}
        >
          <SculptedBall />
        </div>

        <div
          ref={rankRef}
          className="absolute right-0 bottom-[46%] w-[43%] max-w-[11.5rem] lg:bottom-auto lg:top-[29%] lg:w-[45%] lg:max-w-none"
          style={{ transform: 'translateZ(54px)' }}
        >
          <ElevatedRankCard />
        </div>

        <div
          ref={scoreRef}
          className="absolute bottom-0 left-0 w-[63%] max-w-[16.5rem] lg:bottom-[11%] lg:w-[65%] lg:max-w-none"
          style={{ transform: 'translateZ(66px)' }}
        >
          <ElevatedScoreCard />
        </div>

        <div
          ref={avatarsRef}
          className="absolute right-[4%] bottom-[2%] hidden lg:flex"
          style={{ transform: 'translateZ(48px)' }}
        >
          <ElevatedAvatarStack />
        </div>
      </div>
    </div>
  )
}

function ElevatedCourt() {
  return (
    <svg
      data-animate="hero-court"
      viewBox="0 0 400 500"
      preserveAspectRatio="none"
      className="absolute inset-[3%_16%_2%_12%] h-[95%] w-[72%] -rotate-6 drop-shadow-[0_28px_42px_rgba(0,0,0,0.52)]"
    >
      <defs>
        <linearGradient id="pk-court-apron" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#264a2a" />
          <stop offset="55%" stopColor="#1b351e" />
          <stop offset="100%" stopColor="#132615" />
        </linearGradient>
        <linearGradient id="pk-court-surface" x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="#356f38" />
          <stop offset="50%" stopColor="#2a5a2c" />
          <stop offset="100%" stopColor="#204722" />
        </linearGradient>
        <radialGradient id="pk-court-spot" cx="52%" cy="38%" r="52%">
          <stop offset="0%" stopColor="#cff26b" stopOpacity="0.22" />
          <stop offset="60%" stopColor="#cff26b" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#cff26b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pk-kitchen-wash" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#cff26b" stopOpacity="0.14" />
          <stop offset="50%" stopColor="#cff26b" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#cff26b" stopOpacity="0.14" />
        </linearGradient>
      </defs>

      {/* Outer court apron with subtle specular rim */}
      <rect x="0" y="0" width="400" height="500" rx="22" fill="url(#pk-court-apron)" />
      <rect x="1.5" y="1.5" width="397" height="497" rx="20.5" fill="none" stroke="#cff26b" strokeOpacity="0.18" strokeWidth="1.5" />

      {/* Playing surface + overhead stadium light */}
      <rect x="30" y="30" width="340" height="440" rx="4" fill="url(#pk-court-surface)" />
      <rect x="30" y="30" width="340" height="440" rx="4" fill="url(#pk-court-spot)" />

      {/* Kitchen (non-volley zone) subtle glow */}
      <rect x="30" y="190" width="340" height="120" fill="url(#pk-kitchen-wash)" />

      {/* Crisp chalk court lines (animated draw-in) */}
      <g stroke="#F4F1E8" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.94">
        <rect data-court-line x="30" y="30" width="340" height="440" />
        <line data-court-line x1="30" y1="190" x2="370" y2="190" />
        <line data-court-line x1="30" y1="310" x2="370" y2="310" />
        <line data-court-line x1="200" y1="30" x2="200" y2="190" />
        <line data-court-line x1="200" y1="310" x2="200" y2="470" />
      </g>

      {/* Net shadow + net cord + posts */}
      <rect x="12" y="254" width="376" height="10" rx="5" fill="#0b0d0b" opacity="0.35" />
      <line x1="12" y1="250" x2="388" y2="250" stroke="#111311" strokeWidth="8" strokeLinecap="round" />
      <line x1="14" y1="248.5" x2="386" y2="248.5" stroke="#F4F1E8" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="14" cy="250" r="6" fill="#232723" stroke="#F4F1E8" strokeOpacity="0.3" strokeWidth="1.5" />
      <circle cx="386" cy="250" r="6" fill="#232723" stroke="#F4F1E8" strokeOpacity="0.3" strokeWidth="1.5" />
    </svg>
  )
}

function SculptedPaddle() {
  return (
    <svg
      data-animate="hero-paddle"
      viewBox="0 0 120 200"
      className="w-full rotate-[24deg] drop-shadow-[0_22px_28px_rgba(0,0,0,0.52)]"
    >
      <defs>
        <linearGradient id="pk-paddle-body" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#ff9b5e" />
          <stop offset="45%" stopColor="#ff7a2f" />
          <stop offset="100%" stopColor="#d95614" />
        </linearGradient>
        <linearGradient id="pk-paddle-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ff8e47" />
          <stop offset="100%" stopColor="#e8621d" />
        </linearGradient>
        <linearGradient id="pk-paddle-grip" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#262b26" />
          <stop offset="50%" stopColor="#121512" />
          <stop offset="100%" stopColor="#0a0c0a" />
        </linearGradient>
      </defs>
      {/* Sculpted outer rim */}
      <rect x="10" y="0" width="100" height="128" rx="44" fill="url(#pk-paddle-body)" />
      {/* Inner hitting face with subtle specular edge */}
      <rect x="19" y="9" width="82" height="110" rx="36" fill="url(#pk-paddle-face)" stroke="#111311" strokeOpacity="0.22" strokeWidth="3.5" />
      <rect x="23" y="13" width="74" height="102" rx="32" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.5" />
      {/* Tapered throat + ribbed grip */}
      <path d="M46 122 L74 122 L72 192 Q60 200 48 192 Z" fill="url(#pk-paddle-grip)" />
      <g stroke="#343b34" strokeWidth="3.5" strokeLinecap="round">
        <line x1="50" y1="138" x2="70" y2="142" />
        <line x1="50" y1="152" x2="70" y2="156" />
        <line x1="50" y1="166" x2="70" y2="170" />
        <line x1="50" y1="180" x2="70" y2="184" />
      </g>
    </svg>
  )
}

function SculptedBall() {
  return (
    <svg
      data-animate="hero-ball"
      viewBox="0 0 100 100"
      className="w-full drop-shadow-[0_18px_22px_rgba(0,0,0,0.48)]"
    >
      <defs>
        <radialGradient id="pk-hero-ball-grad" cx="34%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#eeffad" />
          <stop offset="48%" stopColor="#cff26b" />
          <stop offset="86%" stopColor="#9cc432" />
          <stop offset="100%" stopColor="#779b1e" />
        </radialGradient>
        <radialGradient id="pk-hero-hole-grad" cx="62%" cy="62%" r="65%">
          <stop offset="0%" stopColor="#567514" />
          <stop offset="70%" stopColor="#739822" />
          <stop offset="100%" stopColor="#8eb636" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="47" fill="url(#pk-hero-ball-grad)" />
      {/* Crisp studio rim highlight */}
      <circle cx="50" cy="50" r="46" fill="none" stroke="#f6ffcf" strokeOpacity="0.45" strokeWidth="1.5" />
      {/* Recessed shaded perforations */}
      <g fill="url(#pk-hero-hole-grad)" stroke="#f0ffba" strokeOpacity="0.28" strokeWidth="0.9">
        <circle cx="34" cy="30" r="6.3" />
        <circle cx="62" cy="24" r="6.3" />
        <circle cx="72" cy="52" r="6.3" />
        <circle cx="50" cy="70" r="6.3" />
        <circle cx="26" cy="58" r="6.3" />
        <circle cx="50" cy="46" r="5.4" />
      </g>
    </svg>
  )
}

function ElevatedScoreCard() {
  const m = DEMO.heroMatch
  const [ref, inView] = useInView<HTMLDivElement>()
  const a = m.scoreA + useLoop(5, 2400, inView)
  return (
    <div
      ref={ref}
      data-ui
      data-animate="hero-score"
      className="rounded-2xl border border-line/40 bg-text p-3.5 text-page shadow-[0_24px_48px_rgba(0,0,0,0.45)] lg:p-4"
    >
      <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
        <span>Match {m.number} · Court {m.court}</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-paddle px-2 py-0.5 text-ink">
          <span className="live-dot">●</span> Live
        </span>
      </div>
      <div className="mt-1.5 grid grid-cols-[1fr_auto] items-center gap-x-3">
        <span className="truncate text-sm font-extrabold">{m.teamA}</span>
        <span key={a} className="brand-display numeric animate-[pop_240ms_var(--ease-snap)] text-[2.75rem] lg:text-5xl">
          {a}
        </span>
        <span className="truncate text-sm font-bold opacity-75">{m.teamB}</span>
        <span className="brand-display numeric text-[2.75rem] opacity-40 lg:text-5xl">{m.scoreB}</span>
      </div>
    </div>
  )
}

function ElevatedRankCard() {
  return (
    <div
      data-ui
      data-animate="hero-rank"
      className="rounded-2xl border border-line/80 bg-surface/95 p-3 text-text shadow-[0_20px_40px_rgba(0,0,0,0.48)] backdrop-blur-md lg:p-4"
    >
      <p className="text-xs font-extrabold text-muted">PickleRank</p>
      <p className="mt-0.5 flex items-baseline gap-2">
        <NumberTicker value={DEMO.leaderRating} from={1000} className="brand-display text-[2.5rem] text-text lg:text-5xl" />
        <span className="text-xs font-extrabold text-accent">▲ {DEMO.delta}</span>
      </p>
      <div className="mt-1.5 flex gap-1">
        {['W', 'W', 'L', 'W'].map((r, i) => (
          <span
            key={i}
            className={`grid size-5 place-items-center rounded text-xs font-black ${
              r === 'W' ? 'bg-pickle text-ink' : 'bg-raised text-muted'
            }`}
          >
            {r}
          </span>
        ))}
      </div>
    </div>
  )
}

function ElevatedAvatarStack() {
  return (
    <div data-ui data-animate="hero-avatars" className="flex -space-x-2.5">
      {DEMO.ranks.map((r, i) => (
        <span
          key={r.name}
          className={`pk-avatar-chip relative grid size-11 place-items-center rounded-full border-2 border-page text-sm font-extrabold shadow-lg ${
            i === 0 ? 'bg-ball text-ink' : 'bg-raised text-text'
          }`}
        >
          {r.avatar}
        </span>
      ))}
    </div>
  )
}
