/** Search and filters for "Your games": who, which group, format, result and when (local time). */
import type { HistoryItem } from '../sync/overall'
import type { MatchFormat } from './types'

export type Range = 'all' | 'week' | 'month' | 'custom'

export interface HistoryFilters {
  query: string
  groupId: string
  format: 'all' | MatchFormat
  result: 'all' | 'won' | 'lost'
  range: Range
  /** YYYY-MM-DD, or '' for open. Custom range only. */
  from: string
  to: string
}

export const NO_FILTERS: HistoryFilters = { query: '', groupId: '', format: 'all', result: 'all', range: 'all', from: '', to: '' }

export const isFiltered = (f: HistoryFilters) =>
  (Object.keys(NO_FILTERS) as (keyof HistoryFilters)[]).some((k) => f[k] !== NO_FILTERS[k])

const day = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}

/** [start, end) in ms for the range, or null for no limit on that side. */
function window(f: HistoryFilters, now: Date): [number | null, number | null] {
  if (f.range === 'week') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
    return [start.getTime(), null]
  }
  if (f.range === 'month') return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), null]
  if (f.range === 'custom') {
    const to = f.to ? day(f.to) : null
    return [f.from ? day(f.from).getTime() : null, to ? new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1).getTime() : null]
  }
  return [null, null]
}

export function filterHistory(items: HistoryItem[], pid: string, f: HistoryFilters, now: Date): HistoryItem[] {
  const q = f.query.trim().toLowerCase()
  const [from, to] = window(f, now)
  return items.filter((it) => {
    const m = it.match
    if (f.groupId && m.group_id !== f.groupId) return false
    if (f.format !== 'all' && m.format !== f.format) return false
    if (f.result !== 'all') {
      const won = m.winner === it.roster.find((r) => r.player_id === pid)?.team
      if (won !== (f.result === 'won')) return false
    }
    const t = m.finished_at ? new Date(m.finished_at).getTime() : NaN
    if (from !== null && !(t >= from)) return false
    if (to !== null && !(t < to)) return false
    if (q && !it.roster.some((r) => r.player_id !== pid && r.display_name.toLowerCase().includes(q))) return false
    return true
  })
}
