import { useId } from 'react'

/** AAA Brand Mark (3D Apex Chalk-Slash — obsidian tile, volt-lime pickleball, chalk velocity cut). */
export function BrandIcon({ className = 'size-8' }: { className?: string }) {
  const uid = useId().replace(/:/g, '')
  const ballId = `pk-ball-${uid}`
  return (
    <svg viewBox="0 0 128 128" aria-hidden="true" className={`shrink-0 ${className}`}>
      <defs>
        <radialGradient id={ballId} cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#e9ff93" />
          <stop offset="65%" stopColor="#cff26b" />
          <stop offset="100%" stopColor="#99c932" />
        </radialGradient>
      </defs>
      <rect width="128" height="128" rx="28" fill="#111311" />
      <rect x="3" y="3" width="122" height="122" rx="25" fill="none" stroke="#f4f1e8" strokeOpacity="0.14" strokeWidth="1.5" />
      <path d="M18 92 C32 116 98 110 112 42 C96 96 42 104 18 92 Z" fill="#f4f1e8" />
      <circle cx="63" cy="58" r="33" fill={`url(#${ballId})`} />
      <g fill="#111311">
        <circle cx="50" cy="45" r="4.8" />
        <circle cx="71" cy="42" r="4.8" />
        <circle cx="81" cy="58" r="4.8" />
        <circle cx="63" cy="59" r="4.5" />
        <circle cx="46" cy="64" r="4.8" />
        <circle cx="63" cy="76" r="4.8" />
      </g>
      <path d="M24 38 C42 18 82 14 102 26" fill="none" stroke="#cff26b" strokeOpacity="0.45" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span data-animate="logo" className={`brand-display inline-flex items-center gap-2 text-2xl tracking-tight ${className}`}>
      <BrandIcon className="size-7" />
      <span>
        PICKLE<span className="text-accent">.</span>
      </span>
    </span>
  )
}
