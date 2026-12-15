/**
 * GPU-friendly animated SVG particle overlays for the profile card and
 * preview icons for the Particle Effects Gallery (M18).
 */
import type { ParticleFxId } from '../domain/particleFx'

export function ParticleOverlay({ id }: { id: ParticleFxId }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 140"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 size-full overflow-hidden"
    >
      {overlayMarkup(id)}
    </svg>
  )
}

function overlayMarkup(id: ParticleFxId) {
  switch (id) {
    case 'solar-embers':
      return (
        <g>
          <circle cx="46" cy="112" r="3" fill="#facc15" className="pk-fx-float" />
          <circle cx="118" cy="34" r="2.2" fill="#fb923c" className="pk-fx-float" />
          <circle cx="242" cy="96" r="2.8" fill="#fde047" className="pk-fx-float" />
          <circle cx="318" cy="30" r="3.4" fill="#facc15" className="pk-fx-float" />
          <path d="M294 26 L297 34 L305 37 L297 40 L294 48 L291 40 L283 37 L291 34 Z" fill="#fef08a" className="pk-fx-float" />
        </g>
      )
    case 'plasma-arcs':
      return (
        <g className="pk-fx-arc" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="200,115 232,92 246,102 284,74 302,84 342,50" stroke="#c084fc" strokeWidth="2.5" />
          <polyline points="212,126 244,104 260,114 296,86 314,95 348,66" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="342" cy="50" r="3" fill="#e879f9" />
        </g>
      )
    case 'frost-shards':
      return (
        <g className="pk-fx-drift" fill="#7dd3fc">
          <polygon points="274,24 281,38 274,52 267,38" opacity="0.7" />
          <polygon points="318,48 323,58 318,68 313,58" opacity="0.55" />
          <polygon points="236,92 241,102 236,112 231,102" opacity="0.45" />
          <polygon points="88,20 92,28 88,36 84,28" opacity="0.4" />
        </g>
      )
    case 'verdant-spores':
      return (
        <g className="pk-fx-float">
          <circle cx="272" cy="34" r="3.2" fill="#4ade80" opacity="0.7" />
          <circle cx="308" cy="64" r="4.5" fill="#22c55e" opacity="0.55" />
          <circle cx="244" cy="100" r="2.6" fill="#cff26b" opacity="0.75" />
          <circle cx="332" cy="96" r="2.2" fill="#86efac" opacity="0.65" />
        </g>
      )
    case 'prism-nova':
      return (
        <g className="pk-fx-spin" style={{ transformOrigin: '304px 68px' }} fill="none" stroke="#facc15" strokeWidth="1.8" opacity="0.6">
          <polygon points="304,34 333,84 275,84" />
          <polygon points="304,102 333,52 275,52" />
          <circle cx="304" cy="68" r="4" fill="#fef08a" />
        </g>
      )
    case 'tidal-mist':
      return (
        <g className="pk-fx-drift" fill="none" strokeLinecap="round">
          <path d="M180 96 Q220 74 260 96 T344 90" stroke="#a855f7" strokeWidth="3" opacity="0.55" />
          <path d="M196 112 Q236 90 276 112 T352 106" stroke="#38bdf8" strokeWidth="2.5" opacity="0.5" />
        </g>
      )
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
  }
}
