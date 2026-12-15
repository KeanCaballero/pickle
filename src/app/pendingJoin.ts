/**
 * A join link opened before signing in (M10): the code waits in this tab
 * until a player is signed in, then the join resumes once.
 */
const KEY = 'pickle.pendingJoin'

export function savePendingJoin(code: string): void {
  sessionStorage.setItem(KEY, code)
}

/** The waiting code, removed as it's read. */
export function takePendingJoin(): string | null {
  const code = sessionStorage.getItem(KEY)
  sessionStorage.removeItem(KEY)
  return code
}
