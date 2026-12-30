/**
 * Restrained Magic UI presentation accents mapped strictly to PICKLE's --pk-* tokens.
 * Zero extra runtime dependencies; GPU-only transforms/opacity; full reduced-motion support.
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { reducedMotion } from './motion'

/** Subtle traveling chartreuse border highlight (use at most 1 per viewport). */
export function BorderBeam({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`pk-border-beam pointer-events-none absolute inset-0 rounded-[inherit] ${className}`}
    />
  )
}

/** Pointer-tracking radial surface sheen using CSS vars on a DOM ref (zero React re-renders). */
export function SpotlightCard({
  children,
  className = '',
  style,
  'data-bento-card': dataBentoCard,
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
  'data-bento-card'?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`)
    el.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`)
  }

  return (
    <div
      ref={ref}
      data-bento-card={dataBentoCard ? '' : undefined}
      onPointerMove={handleMove}
      style={style}
      className={`pk-spotlight-card relative overflow-hidden ${className}`}
    >
      {children}
    </div>
  )
}

/** Smooth numeric ticker; renders final value immediately under prefers-reduced-motion. */
export function NumberTicker({
  value,
  from = 1000,
  className = '',
  prefix = '',
  suffix = '',
}: {
  value: number
  from?: number
  className?: string
  prefix?: string
  suffix?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || reducedMotion() || typeof IntersectionObserver === 'undefined') return
    let raf = 0
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        io.disconnect()
        const t0 = performance.now()
        const step = (now: number) => {
          const p = Math.min(1, (now - t0) / 1100)
          const eased = 1 - (1 - p) ** 4
          el.textContent = `${prefix}${Math.round(from + (value - from) * eased)}${suffix}`
          if (p < 1) raf = requestAnimationFrame(step)
        }
        raf = requestAnimationFrame(step)
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [from, prefix, suffix, value])

  return (
    <span ref={ref} className={`numeric ${className}`}>
      {prefix}
      {value}
      {suffix}
    </span>
  )
}

/** Seamless horizontal capability strip; pauses on hover and stays static under reduced motion. */
export function FeatureMarquee({ items }: { items: readonly string[] }) {
  const track = (duplicate: boolean) => (
    <div
      aria-hidden={duplicate || undefined}
      data-marquee-dup={duplicate ? 'true' : undefined}
      className="pk-marquee-track flex shrink-0 items-center gap-3 pr-3"
    >
      {items.map((item) => (
        <span
          key={item}
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-bold text-text"
        >
          <span aria-hidden className="size-1.5 rounded-full bg-ball" />
          {item}
        </span>
      ))}
    </div>
  )

  return (
    <div className="pk-marquee group relative overflow-hidden py-3 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
      <div className="pk-marquee-rail flex w-max">
        {track(false)}
        {track(true)}
      </div>
    </div>
  )
}
