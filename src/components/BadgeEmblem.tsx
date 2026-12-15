/**
 * Collectible SVG badge emblems for all 11 PICKLE achievements.
 * Offline-first, zero external assets, crisp at every size.
 */
interface Props {
  id: string
  earned: boolean
  size?: 'sm' | 'md' | 'lg'
}

const SIZES = { sm: 'size-10', md: 'size-12', lg: 'size-14' }

export function BadgeEmblem({ id, earned, size = 'md' }: Props) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`${SIZES[size]} shrink-0 transition-transform duration-200 ${earned ? 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]' : 'opacity-45 grayscale'}`}
    >
      <defs>
        <linearGradient id="pk-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff2a6" />
          <stop offset="45%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#a16207" />
        </linearGradient>
        <linearGradient id="pk-bronze" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f3b07c" />
          <stop offset="50%" stopColor="#b86b35" />
          <stop offset="100%" stopColor="#6b3818" />
        </linearGradient>
        <linearGradient id="pk-silver" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="50%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="pk-mythic" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#cff26b" />
          <stop offset="45%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id="pk-fire" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#dc2626" />
          <stop offset="50%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#fde047" />
        </linearGradient>
        <linearGradient id="pk-ice" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id="pk-obsidian" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3b0764" />
          <stop offset="50%" stopColor="#1e1b4b" />
          <stop offset="100%" stopColor="#09090b" />
        </linearGradient>
        <linearGradient id="pk-duo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="55%" stopColor="#2dd4bf" />
          <stop offset="100%" stopColor="#cff26b" />
        </linearGradient>
      </defs>
      {artwork(id)}
    </svg>
  )
}

function artwork(id: string) {
  switch (id) {
    case 'first-win':
      return (
        <g>
          {/* Laurel wreath */}
          <path d="M16 46 C9 38 9 24 18 16 M48 46 C55 38 55 24 46 16" fill="none" stroke="url(#pk-gold)" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M12 31 L17 29 M12 37 L18 35 M52 31 L47 29 M52 37 L46 35" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
          {/* Cup */}
          <path d="M21 15 H43 V27 C43 34 38 39 32 39 C26 39 21 34 21 27 Z" fill="url(#pk-gold)" stroke="#713f12" strokeWidth="1.4" />
          <path d="M21 19 H15 C15 26 17 29 21 29 M43 19 H49 C49 26 47 29 43 29" fill="none" stroke="url(#pk-gold)" strokeWidth="2.8" />
          <circle cx="32" cy="25" r="5" fill="#fef08a" stroke="#a16207" strokeWidth="1" />
          <circle cx="30.5" cy="24" r="1" fill="#a16207" />
          <circle cx="33.5" cy="24" r="1" fill="#a16207" />
          <circle cx="32" cy="26.8" r="1" fill="#a16207" />
          <rect x="29" y="39" width="6" height="8" fill="url(#pk-gold)" />
          <rect x="22" y="47" width="20" height="5" rx="2" fill="url(#pk-bronze)" stroke="#713f12" strokeWidth="1.2" />
        </g>
      )

    case 'games-10':
      return (
        <g>
          <path d="M32 7 L51 14 V33 C51 45 43 52 32 57 C21 52 13 45 13 33 V14 Z" fill="url(#pk-bronze)" stroke="#fde68a" strokeWidth="2" />
          <path d="M32 11 L47 17 V32 C47 42 40 48 32 52 C24 48 17 42 17 32 V17 Z" fill="#431d0d" opacity="0.55" />
          <text x="32" y="34" textAnchor="middle" fill="#fef3c7" fontSize="18" fontWeight="900">10</text>
          <path d="M24 44 L40 36 M40 44 L24 36" stroke="#f3b07c" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )

    case 'games-50':
      return (
        <g>
          {/* Wings */}
          <path d="M17 24 L5 19 L9 27 L5 32 L15 35 Z" fill="url(#pk-silver)" />
          <path d="M47 24 L59 19 L55 27 L59 32 L49 35 Z" fill="url(#pk-silver)" />
          {/* Shield */}
          <path d="M32 9 L49 16 V34 C49 45 41 51 32 56 C23 51 15 45 15 34 V16 Z" fill="url(#pk-silver)" stroke="#38bdf8" strokeWidth="2" />
          <path d="M32 13 L45 19 V33 C45 42 39 47 32 51 C25 47 19 42 19 33 V19 Z" fill="#1e293b" />
          <text x="32" y="36" textAnchor="middle" fill="#e0f2fe" fontSize="17" fontWeight="900">50</text>
        </g>
      )

    case 'games-100':
      return (
        <g>
          {/* Double wings */}
          <path d="M16 20 L4 14 L8 24 L4 31 L14 36 Z" fill="url(#pk-silver)" />
          <path d="M48 20 L60 14 L56 24 L60 31 L50 36 Z" fill="url(#pk-silver)" />
          <path d="M32 10 L49 17 V34 C49 45 41 52 32 57 C23 52 15 45 15 34 V17 Z" fill="#312e81" stroke="#c084fc" strokeWidth="2.2" />
          <polygon points="32,6 34,11 39,11 35,14 36.5,19 32,16 27.5,19 29,14 25,11 30,11" fill="#fde047" />
          <text x="32" y="39" textAnchor="middle" fill="#f5f3ff" fontSize="14.5" fontWeight="900">100</text>
        </g>
      )

    case 'wins-10':
      return (
        <g>
          <path d="M14 44 C8 35 10 22 19 16 M50 44 C56 35 54 22 45 16" fill="none" stroke="url(#pk-gold)" strokeWidth="3" strokeLinecap="round" />
          <circle cx="24" cy="11" r="2" fill="#fde047" />
          <circle cx="32" cy="8.5" r="2.5" fill="#fde047" />
          <circle cx="40" cy="11" r="2" fill="#fde047" />
          <path d="M22 17 H42 V29 C42 35 37 40 32 40 C27 40 22 35 22 29 Z" fill="url(#pk-gold)" stroke="#713f12" strokeWidth="1.4" />
          <text x="32" y="31" textAnchor="middle" fill="#422006" fontSize="12" fontWeight="900">10</text>
          <rect x="29" y="40" width="6" height="7" fill="url(#pk-gold)" />
          <rect x="22" y="47" width="20" height="5" rx="2" fill="url(#pk-gold)" />
        </g>
      )

    case 'wins-50':
      return (
        <g>
          {/* Golden wings */}
          <path d="M18 24 L5 17 L9 27 L6 35 L18 39 Z" fill="url(#pk-gold)" />
          <path d="M46 24 L59 17 L55 27 L58 35 L46 39 Z" fill="url(#pk-gold)" />
          {/* Crown */}
          <path d="M23 16 L26 9 L32 13 L38 9 L41 16 Z" fill="#fde047" stroke="#a16207" strokeWidth="1.2" />
          {/* Emblem */}
          <circle cx="32" cy="34" r="15" fill="url(#pk-gold)" stroke="#713f12" strokeWidth="1.8" />
          <circle cx="32" cy="34" r="11.5" fill="#422006" />
          <text x="32" y="37" textAnchor="middle" fill="#fef08a" fontSize="13.5" fontWeight="900">50</text>
          <rect x="19" y="46" width="26" height="8" rx="3" fill="url(#pk-gold)" stroke="#713f12" strokeWidth="1.2" />
          <text x="32" y="52" textAnchor="middle" fill="#422006" fontSize="6.5" fontWeight="900">WINS</text>
        </g>
      )

    case 'streak-5':
      return (
        <g>
          {/* Flame aura */}
          <path d="M32 6 C42 16 50 24 47 38 C45 48 38 54 32 56 C22 53 16 45 17 34 C18 24 26 18 32 6 Z" fill="url(#pk-fire)" />
          {/* Paddle */}
          <rect x="24" y="19" width="16" height="22" rx="6" transform="rotate(24 32 30)" fill="#18181b" stroke="#fde047" strokeWidth="2.2" />
          <rect x="22" y="40" width="5" height="12" rx="2" transform="rotate(24 24.5 46)" fill="#f97316" />
          <text x="33" y="34" textAnchor="middle" fill="#fef08a" fontSize="13" fontWeight="900">5</text>
        </g>
      )

    case 'shutout':
      return (
        <g>
          {/* Mythic emerald-gold fire */}
          <path d="M22 24 C20 14 27 8 32 5 C37 8 44 14 42 24 Z" fill="#cff26b" opacity="0.85" />
          {/* Golden wings */}
          <path d="M18 26 L4 18 L8 29 L5 38 L19 42 Z" fill="url(#pk-gold)" />
          <path d="M46 26 L60 18 L56 29 L59 38 L45 42 Z" fill="url(#pk-gold)" />
          {/* Crown */}
          <path d="M23 19 L26 11 L32 15 L38 11 L41 19 Z" fill="#fef08a" stroke="#a16207" strokeWidth="1.3" />
          {/* The Golden Pickleball */}
          <circle cx="32" cy="34" r="14" fill="url(#pk-mythic)" stroke="#713f12" strokeWidth="1.8" />
          <circle cx="27" cy="30" r="2.1" fill="#713f12" />
          <circle cx="37" cy="30" r="2.1" fill="#713f12" />
          <circle cx="32" cy="34" r="2.1" fill="#713f12" />
          <circle cx="27" cy="39" r="2.1" fill="#713f12" />
          <circle cx="37" cy="39" r="2.1" fill="#713f12" />
          {/* Banner */}
          <rect x="15" y="48" width="34" height="9" rx="3.5" fill="url(#pk-gold)" stroke="#713f12" strokeWidth="1.2" />
          <text x="32" y="54.5" textAnchor="middle" fill="#422006" fontSize="6.5" fontWeight="900">MYTHIC</text>
        </g>
      )

    case 'nail-biter':
      return (
        <g>
          {/* Electric glow */}
          <circle cx="32" cy="31" r="21" fill="#eab308" opacity="0.2" />
          {/* Paddle */}
          <rect x="22" y="14" width="20" height="26" rx="7" transform="rotate(-18 32 27)" fill="#1f2937" stroke="#fde047" strokeWidth="2.4" />
          <rect x="34" y="38" width="5.5" height="14" rx="2" transform="rotate(-18 36.7 45)" fill="#eab308" />
          {/* Lightning bolt */}
          <polygon points="35,14 25,30 32,30 28,44 41,26 34,26" fill="#fef08a" stroke="#ca8a04" strokeWidth="1.2" />
        </g>
      )

    case 'partner-5':
      return (
        <g>
          {/* Wings */}
          <path d="M17 28 L5 22 L9 32 L16 37 Z" fill="url(#pk-gold)" />
          <path d="M47 28 L59 22 L55 32 L48 37 Z" fill="url(#pk-gold)" />
          {/* Crossed paddles */}
          <circle cx="26" cy="21" r="7" fill="url(#pk-gold)" stroke="#713f12" strokeWidth="1.3" />
          <circle cx="38" cy="21" r="7" fill="url(#pk-gold)" stroke="#713f12" strokeWidth="1.3" />
          {/* Clasped shield */}
          <circle cx="32" cy="35" r="13" fill="#422006" stroke="url(#pk-gold)" strokeWidth="2.4" />
          <path d="M24 35 L29 40 L40 30" fill="none" stroke="#cff26b" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )

    case 'deuce-master':
      return (
        <g>
          {/* Faceted ice crystal octagon */}
          <polygon points="32,5 52,16 56,37 44,55 20,55 8,37 12,16" fill="url(#pk-ice)" stroke="#e0f2fe" strokeWidth="2" />
          <polygon points="32,10 47,19 50,35 41,49 23,49 14,35 17,19" fill="#0f172a" opacity="0.82" />
          <path d="M32 13 V50 M16 24 L48 40 M48 24 L16 40" stroke="#7dd3fc" strokeWidth="1.2" opacity="0.45" />
          <text x="32" y="37" textAnchor="middle" fill="#e0f2fe" fontSize="13.5" fontWeight="900">+2</text>
          <polygon points="32,12 34,16 38,16 35,19 36,23 32,20.5 28,23 29,19 26,16 30,16" fill="#fef08a" />
        </g>
      )

    case 'blowout-5':
      return (
        <g>
          {/* Kinetic smash shield */}
          <path d="M32 6 L54 15 L49 42 L32 58 L15 42 L10 15 Z" fill="#18181b" stroke="url(#pk-fire)" strokeWidth="2.4" />
          <path d="M24 14 L38 14 L31 30 L42 30 L24 50 L29 33 L19 33 Z" fill="url(#pk-fire)" stroke="#fef08a" strokeWidth="1.1" strokeLinejoin="round" />
        </g>
      )

    case 'singles-10':
      return (
        <g>
          {/* Crest */}
          <path d="M32 7 L51 16 V36 C51 46 43 52 32 57 C21 52 13 46 13 36 V16 Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
          {/* Wolf/apex chevron fangs */}
          <path d="M20 26 L32 16 L44 26 L40 34 L32 26 L24 34 Z" fill="url(#pk-ice)" />
          <circle cx="32" cy="40" r="7" fill="url(#pk-silver)" stroke="#e0f2fe" strokeWidth="1.2" />
          <text x="32" y="44" textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="900">1v1</text>
        </g>
      )

    case 'streak-10':
      return (
        <g>
          {/* Twin blazing phoenix wings */}
          <path d="M18 32 C6 26 4 14 14 9 C14 17 18 22 25 24 Z" fill="url(#pk-fire)" />
          <path d="M46 32 C58 26 60 14 50 9 C50 17 46 22 39 24 Z" fill="url(#pk-fire)" />
          {/* Radiant flame shield */}
          <path d="M32 6 C44 16 50 28 46 44 C43 52 37 56 32 58 C27 56 21 52 18 44 C14 28 20 16 32 6 Z" fill="url(#pk-fire)" stroke="#fef08a" strokeWidth="1.8" />
          <circle cx="32" cy="35" r="11" fill="#18181b" stroke="#facc15" strokeWidth="1.8" />
          <text x="32" y="39.5" textAnchor="middle" fill="#fef08a" fontSize="13.5" fontWeight="900">10</text>
        </g>
      )

    case 'shutout-3':
      return (
        <g>
          {/* Triple mythic aura flames */}
          <path d="M18 22 C18 11 26 5 32 3 C38 5 46 11 46 22 Z" fill="#cff26b" opacity="0.88" />
          {/* Golden wings */}
          <path d="M17 28 L3 19 L8 31 L4 41 L19 45 Z" fill="url(#pk-mythic)" />
          <path d="M47 28 L61 19 L56 31 L60 41 L45 45 Z" fill="url(#pk-mythic)" />
          {/* Triple-star crown */}
          <path d="M21 19 L25 10 L32 15 L39 10 L43 19 Z" fill="#fef08a" stroke="#a16207" strokeWidth="1.3" />
          {/* 24k Golden Pickleball */}
          <circle cx="32" cy="36" r="14.5" fill="url(#pk-mythic)" stroke="#713f12" strokeWidth="1.8" />
          <circle cx="27" cy="32" r="2" fill="#713f12" opacity="0.65" />
          <circle cx="37" cy="32" r="2" fill="#713f12" opacity="0.65" />
          <circle cx="32" cy="37" r="2" fill="#713f12" opacity="0.65" />
          <circle cx="28" cy="42" r="1.8" fill="#713f12" opacity="0.65" />
          <circle cx="36" cy="42" r="1.8" fill="#713f12" opacity="0.65" />
          <rect x="20" y="48" width="24" height="9" rx="4" fill="#111311" stroke="#facc15" strokeWidth="1.4" />
          <text x="32" y="54.8" textAnchor="middle" fill="#fef08a" fontSize="7.5" fontWeight="900">×3 ZERO</text>
        </g>
      )

    case 'partner-15':
      return (
        <g>
          {/* Twin orbital ring */}
          <ellipse cx="32" cy="32" rx="24" ry="13" transform="rotate(-24 32 32)" fill="none" stroke="url(#pk-duo)" strokeWidth="2.5" />
          <ellipse cx="32" cy="32" rx="24" ry="13" transform="rotate(24 32 32)" fill="none" stroke="#c084fc" strokeWidth="2" opacity="0.85" />
          {/* Dual partner orbs */}
          <circle cx="22" cy="24" r="7" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.6" />
          <circle cx="42" cy="40" r="7" fill="#cff26b" stroke="#f7fee7" strokeWidth="1.6" />
          {/* Center diamond core */}
          <polygon points="32,20 42,32 32,44 22,32" fill="#18181b" stroke="url(#pk-duo)" strokeWidth="2" />
          <text x="32" y="36" textAnchor="middle" fill="#f8fafc" fontSize="11.5" fontWeight="900">15</text>
        </g>
      )

    case 'wins-100':
      return (
        <g>
          {/* Obsidian & 24k Gold Royal Crest */}
          <path d="M16 49 C7 39 7 22 17 13 M48 49 C57 39 57 22 47 13" fill="none" stroke="url(#pk-gold)" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M32 6 L50 15 V36 C50 47 42 54 32 59 C22 54 14 47 14 36 V15 Z" fill="url(#pk-obsidian)" stroke="url(#pk-gold)" strokeWidth="2.6" />
          <path d="M22 21 L26 12 L32 17 L38 12 L42 21 Z" fill="url(#pk-gold)" stroke="#fef08a" strokeWidth="1" />
          <text x="32" y="39" textAnchor="middle" fill="#fef08a" fontSize="14" fontWeight="900">100</text>
          <rect x="19" y="44" width="26" height="8.5" rx="3" fill="url(#pk-gold)" />
          <text x="32" y="50.5" textAnchor="middle" fill="#1c1917" fontSize="6.5" fontWeight="900">CENTURION</text>
        </g>
      )

    default:
      // mixer
      return (
        <g>
          <circle cx="32" cy="32" r="22" fill="#1e293b" stroke="url(#pk-gold)" strokeWidth="3" />
          <path d="M32 32 L32 12 A20 20 0 0 1 50 24 Z" fill="#cff26b" />
          <path d="M32 32 L50 24 A20 20 0 0 1 46 46 Z" fill="#38bdf8" />
          <path d="M32 32 L46 46 A20 20 0 0 1 18 46 Z" fill="#f97316" />
          <path d="M32 32 L18 46 A20 20 0 0 1 14 24 Z" fill="#c084fc" />
          <path d="M32 32 L14 24 A20 20 0 0 1 32 12 Z" fill="#facc15" />
          <circle cx="32" cy="32" r="7" fill="#111311" stroke="#fef08a" strokeWidth="2" />
        </g>
      )
  }
}
