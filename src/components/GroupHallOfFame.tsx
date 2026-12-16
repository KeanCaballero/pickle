import { Award } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { League } from '../app/league'
import { buildGroupHallOfFame, type HallOfFameAward } from '../domain/hallOfFame'

const AWARD_CARD_STYLE: Record<HallOfFameAward['id'], string> = {
  king: 'border-amber-400/45 bg-gradient-to-br from-amber-400/12 via-surface to-surface hover:border-amber-400/75',
  'most-wins': 'border-accent/40 bg-gradient-to-br from-accent/10 via-surface to-surface hover:border-accent/70',
  streak: 'border-orange-400/45 bg-gradient-to-br from-orange-500/12 via-surface to-surface hover:border-orange-400/75',
  duo: 'border-sky-400/45 bg-gradient-to-br from-sky-400/12 via-surface to-surface hover:border-sky-400/75',
  'most-improved': 'border-purple-400/45 bg-gradient-to-br from-purple-500/12 via-surface to-surface hover:border-purple-400/75',
}

/**
 * Museum-grade bespoke metallic SVG emblems for Group Hall of Fame (M31),
 * crafted to match BadgeEmblem.tsx's multi-stop gradient & specular detail.
 */
function HallOfFameEmblem({ id }: { id: HallOfFameAward['id'] }) {
  const uid = `hof-${id}`
  switch (id) {
    case 'king':
      return (
        <svg viewBox="0 0 64 64" className="size-13 shrink-0 drop-shadow-[0_4px_12px_rgba(250,204,21,0.35)]" aria-hidden>
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0.32" />
              <stop offset="65%" stopColor="#1b1810" />
              <stop offset="100%" stopColor="#0f100e" />
            </radialGradient>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="48%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <polygon points="32,4 56,18 56,46 32,60 8,46 8,18" fill={`url(#${uid}-bg)`} stroke={`url(#${uid}-gold)`} strokeWidth="2.4" />
          <polygon points="32,9 51,20 51,44 32,55 13,44 13,20" fill="none" stroke="#fef08a" strokeOpacity="0.28" strokeWidth="1" />
          <path d="M18 40 L15 24 L25 31 L32 18 L39 31 L49 24 L46 40 Z" fill={`url(#${uid}-gold)`} stroke="#fef9c3" strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="18" y="42" width="28" height="4.5" rx="2" fill={`url(#${uid}-gold)`} />
          <circle cx="32" cy="17" r="2.6" fill="#fef9c3" />
          <circle cx="24" cy="36" r="2" fill="#cff26b" />
          <circle cx="32" cy="35" r="2.3" fill="#38bdf8" />
          <circle cx="40" cy="36" r="2" fill="#cff26b" />
        </svg>
      )

    case 'most-wins':
      return (
        <svg viewBox="0 0 64 64" className="size-13 shrink-0 drop-shadow-[0_4px_12px_rgba(207,242,107,0.3)]" aria-hidden>
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#cff26b" stopOpacity="0.3" />
              <stop offset="68%" stopColor="#141c13" />
              <stop offset="100%" stopColor="#0f100e" />
            </radialGradient>
            <linearGradient id={`${uid}-cup`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ecfccb" />
              <stop offset="45%" stopColor="#cff26b" />
              <stop offset="100%" stopColor="#4d7c0f" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="27" fill={`url(#${uid}-bg)`} stroke={`url(#${uid}-cup)`} strokeWidth="2.4" />
          <path d="M13 36 C12 24 18 16 24 14 M51 36 C52 24 46 16 40 14" fill="none" stroke="#cff26b" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
          <path d="M22 18 H42 V28 C42 34.5 37.5 39 32 39 C26.5 39 22 34.5 22 28 Z" fill={`url(#${uid}-cup)`} stroke="#f7fee7" strokeWidth="1.2" />
          <path d="M22 21 H17 C17 27 19 30 22 30 M42 21 H47 C47 27 45 30 42 30" fill="none" stroke={`url(#${uid}-cup)`} strokeWidth="2.4" strokeLinecap="round" />
          <rect x="29.5" y="38.5" width="5" height="7" fill={`url(#${uid}-cup)`} />
          <rect x="23" y="45" width="18" height="4" rx="2" fill={`url(#${uid}-cup)`} />
          <polygon points="32,22 33.8,26 38,26.4 34.8,29.1 35.8,33.2 32,31 28.2,33.2 29.2,29.1 26,26.4 30.2,26" fill="#101310" fillOpacity="0.7" />
        </svg>
      )

    case 'streak':
      return (
        <svg viewBox="0 0 64 64" className="size-13 shrink-0 drop-shadow-[0_4px_12px_rgba(251,146,60,0.38)]" aria-hidden>
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#fb923c" stopOpacity="0.35" />
              <stop offset="68%" stopColor="#1f1410" />
              <stop offset="100%" stopColor="#0f100e" />
            </radialGradient>
            <linearGradient id={`${uid}-fire`} x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#fb923c" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
          </defs>
          <path d="M32 5 L55 15 V33 C55 46 44 55 32 59 C20 55 9 46 9 33 V15 Z" fill={`url(#${uid}-bg)`} stroke={`url(#${uid}-fire)`} strokeWidth="2.4" />
          <path d="M33 14 C37 22 44 25 44 35 C44 43 38.5 48 32 48 C25.5 48 20 43 20 35 C20 29 24 25 26 21 C26.5 25 28.5 26 29 26 C28.5 20 31 16 33 14 Z" fill={`url(#${uid}-fire)`} />
          <path d="M32 28 C35 32 37.5 34.5 37.5 39 C37.5 42.5 35 45 32 45 C29 45 26.5 42.5 26.5 39 C26.5 35.5 29.5 32 32 28 Z" fill="#fef9c3" />
          <circle cx="45" cy="20" r="1.8" fill="#fef08a" />
          <circle cx="19" cy="24" r="1.5" fill="#fb923c" />
        </svg>
      )

    case 'duo':
      return (
        <svg viewBox="0 0 64 64" className="size-13 shrink-0 drop-shadow-[0_4px_12px_rgba(56,189,248,0.34)]" aria-hidden>
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="40%" r="65%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" />
              <stop offset="68%" stopColor="#101a22" />
              <stop offset="100%" stopColor="#0f100e" />
            </radialGradient>
            <linearGradient id={`${uid}-cyan`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
            <linearGradient id={`${uid}-lime`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f7fee7" />
              <stop offset="50%" stopColor="#cff26b" />
              <stop offset="100%" stopColor="#65a30d" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="27" fill={`url(#${uid}-bg)`} stroke={`url(#${uid}-cyan)`} strokeWidth="2.4" />
          <circle cx="24" cy="27" r="9.5" fill={`url(#${uid}-cyan)`} fillOpacity="0.9" />
          <circle cx="40" cy="27" r="9.5" fill={`url(#${uid}-lime)`} fillOpacity="0.9" />
          <path d="M19 44 L25 35 M45 44 L39 35" stroke="#f4f1e8" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="32" cy="27" r="3.5" fill="#fef08a" />
        </svg>
      )

    case 'most-improved':
      return (
        <svg viewBox="0 0 64 64" className="size-13 shrink-0 drop-shadow-[0_4px_12px_rgba(192,132,252,0.36)]" aria-hidden>
          <defs>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="40%" r="65%">
              <stop offset="0%" stopColor="#c084fc" stopOpacity="0.34" />
              <stop offset="68%" stopColor="#1a1224" />
              <stop offset="100%" stopColor="#0f100e" />
            </radialGradient>
            <linearGradient id={`${uid}-prism`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#c084fc" />
              <stop offset="100%" stopColor="#f5d0fe" />
            </linearGradient>
          </defs>
          <polygon points="32,4 58,32 32,60 6,32" fill={`url(#${uid}-bg)`} stroke={`url(#${uid}-prism)`} strokeWidth="2.4" />
          <path d="M18 42 L28 32 L34 37 L46 21" fill="none" stroke={`url(#${uid}-prism)`} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points="37,21 46,21 46,30" fill="none" stroke="#f5d0fe" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="46" cy="21" r="2.8" fill="#fef08a" />
          <circle cx="24" cy="23" r="1.6" fill="#38bdf8" />
        </svg>
      )
  }
}

/**
 * Group Hall of Fame prestige showcase on GroupPage (M30 + M31 AAA metallic emblems).
 */
export function GroupHallOfFame({ league }: { league: League }) {
  const awards = useMemo(() => buildGroupHallOfFame(league), [league])
  if (awards.length === 0) return null

  return (
    <section aria-labelledby="hof-title" className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="hof-title" className="flex items-center gap-2 text-base font-bold">
          <Award className="size-4 text-accent" aria-hidden />
          Hall of fame
        </h2>
        <span className="text-xs font-semibold text-muted">All-time group records</span>
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {awards.map((a) => {
          const cardClass = `block rounded-2xl border p-3.5 transition-all duration-150 hover:-translate-y-0.5 ${AWARD_CARD_STYLE[a.id]}`
          const body = (
            <div className="flex items-center gap-3.5">
              <HallOfFameEmblem id={a.id} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-muted">{a.title}</p>
                <p className="mt-0.5 truncate text-base font-extrabold tracking-tight text-text">{a.holder}</p>
                <p className="numeric mt-0.5 text-xs font-bold text-accent">{a.stat}</p>
              </div>
            </div>
          )
          return (
            <li key={a.id}>
              {a.playerId ? (
                <Link to={`/players/${a.playerId}`} className={cardClass}>
                  {body}
                </Link>
              ) : (
                <div className={cardClass}>{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
