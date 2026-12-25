/**
 * First-time player onboarding & Quick Start checklist domain logic (M28).
 */

export interface OnboardingSlide {
  id: 'court' | 'groups' | 'progress'
  title: string
  body: string
}

export const ONBOARDING_SLIDES: readonly OnboardingSlide[] = [
  {
    id: 'court',
    title: 'Find your court & crew',
    body: 'Create your profile in seconds, join your local pickleball group, and get on court without spreadsheets.',
  },
  {
    id: 'groups',
    title: 'Connect & invite friends',
    body: 'Share a 6-letter join code, spin Pickle Roulette for fair matchups, or run double-elimination brackets.',
  },
  {
    id: 'progress',
    title: 'Track PickleRank & earn VFX',
    body: 'Every game updates your rating, unlocks 18 prestige badges, and earns live profile VFX banners.',
  },
]

export interface QuickStartStep {
  id: 'profile' | 'group' | 'invite' | 'match'
  label: string
  hint: string
  done: boolean
  to: string | null
}

export interface QuickStartState {
  steps: QuickStartStep[]
  completed: number
  total: number
  allDone: boolean
}

export function computeQuickStart(input: {
  hasGroup: boolean
  firstGroupId?: string | null
  maxGroupMembers: number
  matchCount: number
}): QuickStartState {
  const invited = input.hasGroup && input.maxGroupMembers >= 2
  const played = input.matchCount >= 1
  const steps: QuickStartStep[] = [
    {
      id: 'profile',
      label: 'Create your profile',
      hint: 'Your PickleRank identity is ready.',
      done: true,
      to: null,
    },
    {
      id: 'group',
      label: 'Join or create a group',
      hint: 'Groups keep your crew’s rankings, games, and tournaments together.',
      done: input.hasGroup,
      to: '/groups',
    },
    {
      id: 'invite',
      label: 'Invite friends to your crew',
      hint: 'Share your group’s 6-letter code or QR link.',
      done: invited,
      to: input.firstGroupId ? `/groups/${input.firstGroupId}` : '/groups',
    },
    {
      id: 'match',
      label: 'Play your first match',
      hint: 'Score a live game or spin Pickle Roulette to start climbing.',
      done: played,
      to: '/play',
    },
  ]
  const completed = steps.filter((s) => s.done).length
  return {
    steps,
    completed,
    total: steps.length,
    allDone: completed === steps.length,
  }
}

export interface AppTourStep {
  id: string
  selector: string
  badge: string
  title: string
  body: string
  tip: string
}

export const APP_TOUR_STEPS: readonly AppTourStep[] = [
  {
    id: 'new-match',
    selector: '[data-tour="new-match"]',
    badge: 'Step 1 of 6 · Start Playing',
    title: 'Start a match in one tap',
    body: 'Tap New match to spin Court Roulette for fair auto-shuffled matchups, or pick Team A vs Team B manually.',
    tip: 'Scoring works 100% offline on court and syncs automatically when you reconnect.',
  },
  {
    id: 'home-overview',
    selector: '[data-tour="home-overview"]',
    badge: 'Step 2 of 6 · Home Dashboard',
    title: 'Your PickleRank & crew at a glance',
    body: 'See your live PickleRank rating, win rate, active courts, recent games, and Quick Start checklist right here.',
    tip: 'Tap your stats strip anytime to jump straight to the Overall PickleRank leaderboard.',
  },
  {
    id: 'primary-nav',
    selector: '[data-tour="primary-nav"]',
    badge: 'Step 3 of 6 · Navigation',
    title: 'Five clean tabs for everything',
    body: 'Move between Home, Play, Groups, Rankings, and Me without losing your place.',
    tip: 'On phones, slide across the bottom pill to scrub tabs, press & hold a tab for shortcuts, or pull the pill handle up for the Quick Menu.',
  },
  {
    id: 'quick-search',
    selector: '[data-tour="quick-search"]',
    badge: 'Step 4 of 6 · Quick Search',
    title: 'Find any player or group fast',
    body: 'Tap Search right by your thumb (or press Ctrl+K on desktop) to jump straight to any player, group, or match.',
    tip: 'Great for checking a friend’s PickleRank or opening a group board mid-session.',
  },
  {
    id: 'activity-bell',
    selector: '[data-tour="activity-bell"]',
    badge: 'Step 5 of 6 · Live Alerts',
    title: 'Never miss a court call or kudos',
    body: 'The activity bell lights up when your crew finishes a game, sends post-game kudos, or calls your court in a tournament.',
    tip: 'Turn on push alerts in Me → Turn alerts to get notified even when the app is closed.',
  },
  {
    id: 'tour-help',
    selector: '[data-tour="tour-help"]',
    badge: 'Step 6 of 6 · Help Anytime',
    title: 'Replay this tutorial anytime',
    body: 'Tap this "?" button whenever you want a quick refresher or to revisit the Welcome Tour slides.',
    tip: 'You can also launch both tours anytime from Me → Settings or the Side Menu.',
  },
]

const SEEN_KEY = (playerId: string) => `pickle.onboarding.seen.v1.${playerId}`
const APP_TOUR_SEEN_KEY = (playerId: string) => `pickle.apptour.seen.v1.${playerId}`
const DISMISS_QS_KEY = (playerId: string) => `pickle.quickstart.dismissed.v1.${playerId}`

export function hasSeenOnboarding(playerId: string): boolean {
  if (!playerId) return true
  return localStorage.getItem(SEEN_KEY(playerId)) === '1'
}

export function markOnboardingSeen(playerId: string) {
  if (!playerId) return
  localStorage.setItem(SEEN_KEY(playerId), '1')
}

export function hasSeenAppTour(playerId: string): boolean {
  if (!playerId) return true
  return localStorage.getItem(APP_TOUR_SEEN_KEY(playerId)) === '1'
}

export function markAppTourSeen(playerId: string) {
  if (!playerId) return
  localStorage.setItem(APP_TOUR_SEEN_KEY(playerId), '1')
}

export function isQuickStartDismissed(playerId: string): boolean {
  if (!playerId) return true
  return localStorage.getItem(DISMISS_QS_KEY(playerId)) === '1'
}

export function dismissQuickStart(playerId: string) {
  if (!playerId) return
  localStorage.setItem(DISMISS_QS_KEY(playerId), '1')
}
