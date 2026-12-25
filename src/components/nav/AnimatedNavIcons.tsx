export interface AnimatedIconProps {
  active?: boolean
  className?: string
}

/** Home icon: roof springs subtly while threshold illuminates when selected. */
export function HomeNavIcon({ active = false, className = '' }: AnimatedIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-active={active || undefined}
      className={`pk-anim-ico pk-anim-home ${className}`}
    >
      <path className="pk-ico-home-roof" d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5" />
      <path className="pk-ico-home-door" d="M9.5 21v-6a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6" />
    </svg>
  )
}

/** Play icon: PICKLE perforated ball rolls with athletic spin when active. */
export function PlayNavIcon({ active = false, className = '' }: AnimatedIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-active={active || undefined}
      className={`pk-anim-ico pk-anim-play ${className}`}
    >
      <g className="pk-ico-play-ball">
        <circle cx="12" cy="12" r="9" />
        <circle className="pk-ico-play-dot" cx="9" cy="9" r="0.85" fill="currentColor" />
        <circle className="pk-ico-play-dot" cx="15" cy="9" r="0.85" fill="currentColor" />
        <circle className="pk-ico-play-dot" cx="12" cy="13" r="0.85" fill="currentColor" />
        <circle className="pk-ico-play-dot" cx="9" cy="16" r="0.85" fill="currentColor" />
        <circle className="pk-ico-play-dot" cx="15" cy="16" r="0.85" fill="currentColor" />
      </g>
    </svg>
  )
}

/** Groups icon: lead and teammate silhouettes nudge together on selection. */
export function GroupsNavIcon({ active = false, className = '' }: AnimatedIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-active={active || undefined}
      className={`pk-anim-ico pk-anim-groups ${className}`}
    >
      <g className="pk-ico-groups-lead">
        <circle cx="9" cy="7.5" r="3.25" />
        <path d="M3 19.5v-1.25A4.25 4.25 0 0 1 7.25 14h3.5A4.25 4.25 0 0 1 15 18.25v1.25" />
      </g>
      <g className="pk-ico-groups-ally">
        <path d="M16.5 4.5a3 3 0 0 1 0 5.8" />
        <path d="M21 19.5v-1.25a3.75 3.75 0 0 0-2.75-3.6" />
      </g>
    </svg>
  )
}

/** Rankings icon: three leaderboard podium bars rise in staggered sequence. */
export function RankingsNavIcon({ active = false, className = '' }: AnimatedIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-active={active || undefined}
      className={`pk-anim-ico pk-anim-rankings ${className}`}
    >
      <path d="M3.5 20h17" />
      <rect className="pk-ico-rank-bar pk-ico-rank-2" x="4.5" y="11" width="4" height="9" rx="1" />
      <rect className="pk-ico-rank-bar pk-ico-rank-1" x="10" y="5" width="4" height="15" rx="1" />
      <rect className="pk-ico-rank-bar pk-ico-rank-3" x="15.5" y="14" width="4" height="6" rx="1" />
    </svg>
  )
}

/** Me icon: profile head pops gently inside an expanding frame ring. */
export function MeNavIcon({ active = false, className = '' }: AnimatedIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-active={active || undefined}
      className={`pk-anim-ico pk-anim-me ${className}`}
    >
      <circle className="pk-ico-me-ring" cx="12" cy="12" r="9.5" />
      <circle className="pk-ico-me-head" cx="12" cy="9.25" r="2.75" />
      <path className="pk-ico-me-body" d="M6.75 18.5a6.25 6.25 0 0 1 10.5 0" />
    </svg>
  )
}

export const TAB_ICONS = {
  '/home': HomeNavIcon,
  '/play': PlayNavIcon,
  '/groups': GroupsNavIcon,
  '/rankings': RankingsNavIcon,
  '/me': MeNavIcon,
} as const
