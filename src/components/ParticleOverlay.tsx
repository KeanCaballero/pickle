/**
 * GPU-friendly animated SVG particle overlays for the profile card and
 * preview icons for the Particle Effects Gallery (M18 + M19).
 */
import { useId } from 'react'
import type { ParticleFxId } from '../domain/particleFx'

export function ParticleOverlay({ id }: { id: ParticleFxId }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 140"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 size-full overflow-hidden"
    >
      {overlayMarkup(id, uid)}
    </svg>
  )
}

function overlayMarkup(id: ParticleFxId, uid: string) {
  switch (id) {
    case 'solar-embers': {
      const g = `pk-solar-${uid}`
      return (
        <g>
          <defs>
            <radialGradient id={g} cx="85%" cy="22%" r="55%">
              <stop offset="0%" stopColor="#facc15" stopOpacity="0.28" />
              <stop offset="60%" stopColor="#fb923c" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <circle cx="48" cy="116" r="3.2" fill="#facc15" className="pk-fx-rise" />
          <circle cx="96" cy="94" r="2.2" fill="#fb923c" className="pk-fx-rise pk-fx-delay-1" />
          <circle cx="152" cy="122" r="2.6" fill="#fde047" className="pk-fx-rise pk-fx-delay-2" />
          <circle cx="218" cy="108" r="3" fill="#f59e0b" className="pk-fx-rise pk-fx-delay-3" />
          <circle cx="268" cy="118" r="2.5" fill="#fde047" className="pk-fx-rise pk-fx-delay-1" />
          <circle cx="316" cy="102" r="3.6" fill="#facc15" className="pk-fx-rise pk-fx-delay-2" />
          <circle cx="338" cy="48" r="2" fill="#fed7aa" className="pk-fx-float pk-fx-delay-1" />
          <circle cx="256" cy="36" r="2.2" fill="#fef08a" className="pk-fx-float" />
          <path d="M294 20 L297 29 L306 32 L297 35 L294 44 L291 35 L282 32 L291 29 Z" fill="#fef08a" className="pk-fx-pulse" />
          <path d="M332 68 L334 73 L339 75 L334 77 L332 82 L330 77 L325 75 L330 73 Z" fill="#facc15" className="pk-fx-pulse pk-fx-delay-2" />
        </g>
      )
    }

    case 'plasma-arcs': {
      const g = `pk-plasma-${uid}`
      return (
        <g>
          <defs>
            <radialGradient id={g} cx="82%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.26" />
              <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <g className="pk-fx-arc" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="178,120 218,92 234,104 274,70 294,82 344,38" stroke="#c084fc" strokeWidth="2.6" />
            <polyline points="196,130 236,104 252,115 292,84 312,95 352,58" stroke="#38bdf8" strokeWidth="2" />
            <polyline points="242,20 268,40 282,30 314,54" stroke="#e879f9" strokeWidth="1.8" opacity="0.8" className="pk-fx-delay-2" />
          </g>
          <circle cx="344" cy="38" r="3.5" fill="#e879f9" className="pk-fx-pulse" />
          <circle cx="274" cy="70" r="2.4" fill="#7dd3fc" className="pk-fx-pulse pk-fx-delay-1" />
          <circle cx="314" cy="54" r="2.2" fill="#f0abfc" className="pk-fx-float pk-fx-delay-2" />
          <circle cx="218" cy="92" r="2" fill="#38bdf8" className="pk-fx-float pk-fx-delay-3" />
        </g>
      )
    }

    case 'frost-shards': {
      const g = `pk-frost-${uid}`
      return (
        <g>
          <defs>
            <radialGradient id={g} cx="84%" cy="30%" r="55%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <g className="pk-fx-drift" fill="#7dd3fc">
            <polygon points="274,18 282,36 274,54 266,36" opacity="0.75" />
            <polygon points="322,42 328,56 322,70 316,56" opacity="0.6" />
            <polygon points="236,88 242,102 236,116 230,102" opacity="0.5" />
            <polygon points="94,18 99,28 94,38 89,28" opacity="0.45" />
          </g>
          <g className="pk-fx-float pk-fx-delay-1" fill="#bae6fd">
            <polygon points="306,84 311,94 306,104 301,94" opacity="0.65" />
            <polygon points="188,28 192,36 188,44 184,36" opacity="0.4" />
            <circle cx="290" cy="24" r="2" fill="#e0f2fe" />
            <circle cx="340" cy="88" r="2.4" fill="#e0f2fe" />
          </g>
        </g>
      )
    }

    case 'verdant-spores': {
      const g = `pk-verdant-${uid}`
      return (
        <g>
          <defs>
            <radialGradient id={g} cx="80%" cy="60%" r="52%">
              <stop offset="0%" stopColor="#22c55e" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <circle cx="272" cy="34" r="3.4" fill="#4ade80" opacity="0.75" className="pk-fx-float" />
          <circle cx="308" cy="64" r="5" fill="#22c55e" opacity="0.55" className="pk-fx-float pk-fx-delay-1" />
          <circle cx="244" cy="100" r="2.8" fill="#cff26b" opacity="0.8" className="pk-fx-float pk-fx-delay-2" />
          <circle cx="332" cy="96" r="2.4" fill="#86efac" opacity="0.7" className="pk-fx-float pk-fx-delay-3" />
          <circle cx="212" cy="52" r="2" fill="#bbf7d0" opacity="0.6" className="pk-fx-rise pk-fx-delay-1" />
          <circle cx="294" cy="112" r="3" fill="#4ade80" opacity="0.65" className="pk-fx-rise pk-fx-delay-2" />
          <circle cx="342" cy="34" r="2.2" fill="#cff26b" opacity="0.7" className="pk-fx-pulse" />
        </g>
      )
    }

    case 'prism-nova': {
      const g = `pk-prism-${uid}`
      return (
        <g>
          <defs>
            <radialGradient id={g} cx="84%" cy="50%" r="48%">
              <stop offset="0%" stopColor="#facc15" stopOpacity="0.26" />
              <stop offset="55%" stopColor="#cff26b" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#cff26b" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <g className="pk-fx-orbit" style={{ transformOrigin: '304px 68px' }} fill="none" stroke="#cff26b" strokeWidth="1.2" opacity="0.45">
            <circle cx="304" cy="68" r="42" strokeDasharray="6 6" />
          </g>
          <g className="pk-fx-spin" style={{ transformOrigin: '304px 68px' }} fill="none" stroke="#facc15" strokeWidth="1.9" opacity="0.72">
            <polygon points="304,30 337,87 271,87" />
            <polygon points="304,106 337,49 271,49" />
          </g>
          <circle cx="304" cy="68" r="5" fill="#fef08a" className="pk-fx-pulse" />
          <circle cx="248" cy="36" r="2.2" fill="#fde047" className="pk-fx-float pk-fx-delay-1" />
          <circle cx="256" cy="108" r="2.5" fill="#cff26b" className="pk-fx-float pk-fx-delay-2" />
        </g>
      )
    }

    case 'tidal-mist': {
      const g = `pk-tidal-${uid}`
      return (
        <g>
          <defs>
            <linearGradient id={g} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0" />
              <stop offset="55%" stopColor="#a855f7" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.24" />
            </linearGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <g className="pk-fx-wave" fill="none" strokeLinecap="round">
            <path d="M164 82 Q212 58 260 82 T356 76" stroke="#c084fc" strokeWidth="3.2" opacity="0.58" />
            <path d="M180 100 Q228 76 276 100 T358 94" stroke="#38bdf8" strokeWidth="2.6" opacity="0.55" />
          </g>
          <g className="pk-fx-wave pk-fx-delay-2" fill="none" strokeLinecap="round">
            <path d="M196 118 Q244 96 292 118 T358 112" stroke="#818cf8" strokeWidth="2" opacity="0.48" />
          </g>
          <circle cx="246" cy="46" r="2.4" fill="#7dd3fc" className="pk-fx-float" />
          <circle cx="312" cy="38" r="2.8" fill="#d8b4fe" className="pk-fx-float pk-fx-delay-1" />
          <circle cx="336" cy="116" r="2.2" fill="#38bdf8" className="pk-fx-float pk-fx-delay-3" />
        </g>
      )
    }

    case 'court-sparks': {
      const g = `pk-court-${uid}`
      return (
        <g>
          <defs>
            <radialGradient id={g} cx="86%" cy="40%" r="50%">
              <stop offset="0%" stopColor="#cff26b" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#cff26b" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <g className="pk-fx-drift" stroke="#cff26b" strokeWidth="2" strokeLinecap="round" opacity="0.72">
            <line x1="258" y1="30" x2="272" y2="20" />
            <line x1="310" y1="48" x2="328" y2="36" />
            <line x1="278" y1="98" x2="294" y2="86" />
            <line x1="326" y1="106" x2="344" y2="94" />
          </g>
          <circle cx="242" cy="54" r="2.6" fill="#cff26b" className="pk-fx-pulse" />
          <circle cx="298" cy="24" r="2.2" fill="#bef264" className="pk-fx-pulse pk-fx-delay-1" />
          <circle cx="338" cy="68" r="3" fill="#a3e635" className="pk-fx-pulse pk-fx-delay-2" />
          <circle cx="222" cy="108" r="2" fill="#ecfccb" className="pk-fx-rise pk-fx-delay-3" />
        </g>
      )
    }

    case 'fan-favorite': {
      const g = `pk-fan-${uid}`
      return (
        <g>
          <defs>
            <radialGradient id={g} cx="84%" cy="35%" r="55%">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="0.24" />
              <stop offset="60%" stopColor="#2dd4bf" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <path d="M294 26 L297 34 L305 37 L297 40 L294 48 L291 40 L283 37 L291 34 Z" fill="#fda4af" className="pk-fx-pulse" />
          <path d="M332 76 L334 81 L339 83 L334 85 L332 90 L330 85 L325 83 L330 81 Z" fill="#5eead4" className="pk-fx-pulse pk-fx-delay-2" />
          <circle cx="244" cy="94" r="3" fill="#fb7185" className="pk-fx-rise" />
          <circle cx="272" cy="112" r="2.4" fill="#2dd4bf" className="pk-fx-rise pk-fx-delay-1" />
          <circle cx="318" cy="114" r="3.2" fill="#fda4af" className="pk-fx-rise pk-fx-delay-2" />
          <circle cx="228" cy="40" r="2.2" fill="#99f6e4" className="pk-fx-float pk-fx-delay-3" />
        </g>
      )
    }

    case 'rivalry-clash': {
      const g = `pk-rival-${uid}`
      return (
        <g>
          <defs>
            <linearGradient id={g} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="40%" stopColor="#fb7185" stopOpacity="0" />
              <stop offset="70%" stopColor="#fb7185" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.22" />
            </linearGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <g className="pk-fx-arc" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="200,42 238,56 232,68 272,72" stroke="#fb7185" strokeWidth="2.4" />
            <polyline points="348,96 312,82 318,70 276,68" stroke="#38bdf8" strokeWidth="2.4" />
          </g>
          <circle cx="274" cy="70" r="5" fill="#fef08a" className="pk-fx-pulse" />
          <circle cx="274" cy="70" r="11" fill="none" stroke="#fda4af" strokeWidth="1.5" opacity="0.6" className="pk-fx-pulse pk-fx-delay-1" />
          <circle cx="232" cy="96" r="2.2" fill="#fb7185" className="pk-fx-float" />
          <circle cx="324" cy="36" r="2.2" fill="#7dd3fc" className="pk-fx-float pk-fx-delay-2" />
        </g>
      )
    }

    case 'hot-streak': {
      const g = `pk-streak-${uid}`
      return (
        <g>
          <defs>
            <linearGradient id={g} x1="20%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f97316" stopOpacity="0" />
              <stop offset="65%" stopColor="#f97316" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#ec4899" stopOpacity="0.24" />
            </linearGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <g className="pk-fx-wave" fill="none" strokeLinecap="round">
            <path d="M180 124 Q246 84 342 26" stroke="#fb923c" strokeWidth="3" opacity="0.72" />
            <path d="M210 130 Q272 94 352 48" stroke="#f472b6" strokeWidth="2.4" opacity="0.65" />
          </g>
          <circle cx="234" cy="112" r="3" fill="#facc15" className="pk-fx-rise" />
          <circle cx="278" cy="94" r="3.4" fill="#fb923c" className="pk-fx-rise pk-fx-delay-1" />
          <circle cx="316" cy="78" r="2.6" fill="#f472b6" className="pk-fx-rise pk-fx-delay-2" />
          <circle cx="342" cy="26" r="4" fill="#fde047" className="pk-fx-pulse" />
        </g>
      )
    }

    case 'crown-fall': {
      const g = `pk-crown-${uid}`
      return (
        <g>
          <defs>
            <radialGradient id={g} cx="84%" cy="28%" r="55%">
              <stop offset="0%" stopColor="#facc15" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#eab308" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <g className="pk-fx-float" fill="none" stroke="#facc15" strokeWidth="2" strokeLinejoin="round">
            <polygon points="286,50 290,32 300,41 308,28 316,41 326,32 330,50" fill="#facc15" fillOpacity="0.25" />
          </g>
          <polygon points="252,24 258,28 254,34 248,30" fill="#fde047" className="pk-fx-drift" />
          <polygon points="342,68 348,72 344,78 338,74" fill="#cff26b" className="pk-fx-drift pk-fx-delay-1" />
          <polygon points="266,98 272,102 268,108 262,104" fill="#fb923c" className="pk-fx-drift pk-fx-delay-2" />
          <polygon points="312,96 318,100 314,106 308,102" fill="#facc15" className="pk-fx-drift pk-fx-delay-3" />
          <circle cx="222" cy="76" r="2.2" fill="#fef08a" className="pk-fx-pulse" />
        </g>
      )
    }

    case 'void-aurora': {
      const g = `pk-aurora-${uid}`
      return (
        <g>
          <defs>
            <linearGradient id={g} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0" />
              <stop offset="50%" stopColor="#2dd4bf" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0.28" />
            </linearGradient>
          </defs>
          <rect width="360" height="140" fill={`url(#${g})`} />
          <g className="pk-fx-wave" fill="none" strokeLinecap="round">
            <path d="M148 48 Q210 18 272 50 T360 36" stroke="#34d399" strokeWidth="4" opacity="0.55" />
            <path d="M168 78 Q232 48 292 78 T360 68" stroke="#a855f7" strokeWidth="3.5" opacity="0.55" />
            <path d="M190 106 Q250 78 308 106 T360 98" stroke="#38bdf8" strokeWidth="2.5" opacity="0.5" />
          </g>
          <circle cx="236" cy="24" r="2" fill="#a7f3d0" className="pk-fx-pulse" />
          <circle cx="298" cy="20" r="2.4" fill="#e9d5ff" className="pk-fx-pulse pk-fx-delay-1" />
          <circle cx="336" cy="54" r="2" fill="#99f6e4" className="pk-fx-pulse pk-fx-delay-2" />
          <circle cx="268" cy="112" r="2.2" fill="#c4b5fd" className="pk-fx-float pk-fx-delay-3" />
        </g>
      )
    }
  }
}

export function ParticlePreviewIcon({ id }: { id: ParticleFxId }) {
  return (
    <svg viewBox="0 0 64 48" aria-hidden="true" className="h-11 w-14 shrink-0">
      {previewMarkup(id)}
    </svg>
  )
}

function previewMarkup(id: ParticleFxId) {
  switch (id) {
    case 'solar-embers':
      return (
        <g>
          <circle cx="30" cy="26" r="10" fill="none" stroke="#eab308" strokeWidth="2" />
          <path d="M32 10 L34 15 L39 17 L34 19 L32 24 L30 19 L25 17 L30 15 Z" fill="#facc15" />
          <circle cx="19" cy="18" r="2" fill="#f59e0b" />
          <circle cx="43" cy="24" r="2.4" fill="#fb923c" />
          <circle cx="24" cy="37" r="1.8" fill="#fde047" />
        </g>
      )
    case 'plasma-arcs':
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="16,32 26,22 30,27 42,14" stroke="#c084fc" strokeWidth="2.5" />
          <polyline points="20,35 30,25 34,30 46,18" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="42" cy="14" r="2.5" fill="#e879f9" />
        </g>
      )
    case 'frost-shards':
      return (
        <g fill="#38bdf8">
          <polygon points="32,11 36,22 32,33 28,22" />
          <polygon points="21,19 24,26 21,33 18,26" opacity="0.85" />
          <polygon points="43,19 46,26 43,33 40,26" opacity="0.85" />
        </g>
      )
    case 'verdant-spores':
      return (
        <g>
          <circle cx="32" cy="26" r="4.5" fill="#22c55e" />
          <circle cx="23" cy="19" r="2.2" fill="#4ade80" />
          <circle cx="41" cy="18" r="2.4" fill="#86efac" />
          <circle cx="43" cy="31" r="2.2" fill="#4ade80" />
          <circle cx="20" cy="31" r="1.6" fill="#bbf7d0" />
        </g>
      )
    case 'prism-nova':
      return (
        <g fill="none" stroke="#facc15" strokeWidth="2">
          <polygon points="32,10 44,31 20,31" />
          <polygon points="32,38 44,17 20,17" />
          <circle cx="32" cy="24" r="2.5" fill="#fef08a" />
        </g>
      )
    case 'tidal-mist':
      return (
        <g fill="none" strokeLinecap="round">
          <path d="M14 23 Q23 15 32 23 T50 23" stroke="#a855f7" strokeWidth="2.6" />
          <path d="M16 30 Q25 22 34 30 T48 30" stroke="#38bdf8" strokeWidth="2.2" />
        </g>
      )
    case 'court-sparks':
      return (
        <g stroke="#cff26b" strokeWidth="2.4" strokeLinecap="round">
          <line x1="18" y1="30" x2="28" y2="20" />
          <line x1="28" y1="34" x2="40" y2="22" />
          <line x1="36" y1="20" x2="46" y2="12" />
          <circle cx="46" cy="12" r="2.2" fill="#cff26b" stroke="none" />
        </g>
      )
    case 'fan-favorite':
      return (
        <g>
          <path d="M32 10 L35 19 L44 22 L35 25 L32 34 L29 25 L20 22 L29 19 Z" fill="#fb7185" />
          <circle cx="19" cy="33" r="2.4" fill="#2dd4bf" />
          <circle cx="45" cy="14" r="2.2" fill="#99f6e4" />
        </g>
      )
    case 'rivalry-clash':
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="14,18 24,23 22,27 31,26" stroke="#fb7185" strokeWidth="2.4" />
          <polyline points="50,30 40,25 42,21 33,22" stroke="#38bdf8" strokeWidth="2.4" />
          <circle cx="32" cy="24" r="3" fill="#fef08a" stroke="none" />
        </g>
      )
    case 'hot-streak':
      return (
        <g fill="none" strokeLinecap="round">
          <path d="M15 35 Q28 24 44 12" stroke="#fb923c" strokeWidth="3" />
          <path d="M22 37 Q34 27 48 18" stroke="#f472b6" strokeWidth="2.4" />
          <circle cx="44" cy="12" r="2.6" fill="#fde047" stroke="none" />
        </g>
      )
    case 'crown-fall':
      return (
        <g>
          <polygon points="18,32 21,18 28,25 32,14 36,25 43,18 46,32" fill="#facc15" fillOpacity="0.35" stroke="#facc15" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="16" cy="15" r="2" fill="#cff26b" />
          <circle cx="48" cy="15" r="2" fill="#fde047" />
        </g>
      )
    case 'void-aurora':
      return (
        <g fill="none" strokeLinecap="round">
          <path d="M13 21 Q23 12 33 21 T51 19" stroke="#34d399" strokeWidth="2.6" />
          <path d="M15 29 Q25 20 35 29 T49 27" stroke="#a855f7" strokeWidth="2.4" />
          <circle cx="24" cy="14" r="1.6" fill="#e9d5ff" stroke="none" />
          <circle cx="44" cy="34" r="1.6" fill="#a7f3d0" stroke="none" />
        </g>
      )
  }
}
