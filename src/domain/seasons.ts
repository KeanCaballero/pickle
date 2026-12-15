/**
 * Seasons (M13): calendar quarters in the phone's local time, so every phone
 * in a group agrees without a server table. Ids look like "2026-Q4".
 * Group rankings replay only a season's matches, so everyone starts at 1000.
 */

export const CHAMPION_MIN_MATCHES = 5

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function parts(id: string): { year: number; q: number } {
  const [y, q] = id.split('-Q')
  return { year: Number(y), q: Number(q) }
}

export function seasonOf(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`
}

export function seasonStart(id: string): Date {
  const { year, q } = parts(id)
  return new Date(year, (q - 1) * 3, 1)
}

/** Exclusive: the moment the next season starts. */
export function seasonEnd(id: string): Date {
  const { year, q } = parts(id)
  return new Date(year, q * 3, 1)
}

/** "Oct – Dec 2026" */
export function seasonLabel(id: string): string {
  const { year, q } = parts(id)
  return `${MONTHS[(q - 1) * 3]} – ${MONTHS[q * 3 - 1]} ${year}`
}

/** "Oct 1 – Dec 31" */
export function seasonRange(id: string): string {
  const { year, q } = parts(id)
  const last = new Date(year, q * 3, 0) // day 0 = last day of the previous month, safe across DST
  return `${MONTHS[(q - 1) * 3]} 1 – ${MONTHS[last.getMonth()]} ${last.getDate()}`
}

/** Best-ranked player with at least CHAMPION_MIN_MATCHES matches, or null. */
export function seasonChampion<T extends { record: { games: number } }>(ranked: readonly T[]): T | null {
  return ranked.find((r) => r.record.games >= CHAMPION_MIN_MATCHES) ?? null
}
