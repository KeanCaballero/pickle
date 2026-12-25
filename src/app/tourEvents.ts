export const TOUR_REPLAY_EVENT = 'pickle-replay-app-tour'
export const WELCOME_REPLAY_EVENT = 'pickle-replay-welcome-tour'

/** Launch the interactive live spotlight tutorial from any screen. */
export function triggerAppTourReplay(): void {
  window.dispatchEvent(new CustomEvent(TOUR_REPLAY_EVENT))
}

/** Reopen the 3-slide athletic Welcome Tour modal. */
export function triggerWelcomeTourReplay(): void {
  window.dispatchEvent(new CustomEvent(WELCOME_REPLAY_EVENT))
}
