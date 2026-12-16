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

const SEEN_KEY = (playerId: string) => `pickle.onboarding.seen.v1.${playerId}`
const DISMISS_QS_KEY = (playerId: string) => `pickle.quickstart.dismissed.v1.${playerId}`

export function hasSeenOnboarding(playerId: string): boolean {
  if (!playerId) return true
  return localStorage.getItem(SEEN_KEY(playerId)) === '1'
}

export function markOnboardingSeen(playerId: string) {
  if (!playerId) return
  localStorage.setItem(SEEN_KEY(playerId), '1')
}

export function isQuickStartDismissed(playerId: string): boolean {
  if (!playerId) return true
  return localStorage.getItem(DISMISS_QS_KEY(playerId)) === '1'
}

export function dismissQuickStart(playerId: string) {
  if (!playerId) return
  localStorage.setItem(DISMISS_QS_KEY(playerId), '1')
}
