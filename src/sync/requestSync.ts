/** Lets non-React code (e.g. joining a group) ask the running engine to sync now. */
let runner: (() => Promise<void>) | null = null

export function setSyncRunner(fn: (() => Promise<void>) | null) {
  runner = fn
}

export function requestSync(): Promise<void> {
  return runner?.() ?? Promise.resolve()
}
