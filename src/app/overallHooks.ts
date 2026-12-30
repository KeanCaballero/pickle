/**
 * React access to the overall picture (src/sync/overall). Not live queries:
 * a fetch may write its cache to Dexie, which a live query must not do.
 * Each re-fetches when a match finishes on this device.
 */
import Dexie from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../db/schema'
import { overall, type Cached } from '../sync/overall'

/** Changes whenever a match on this device finishes or syncs in. */
function useCompletedVersion() {
  return useLiveQuery(async () => {
    const completedRange = () =>
      db.matches
        .where('[status+finished_at]')
        .between(['completed', Dexie.minKey], ['completed', Dexie.maxKey])
    const [count, latest] = await Promise.all([completedRange().count(), completedRange().last()])
    return `${count}:${latest?.finished_at ?? ''}`
  }, [])
}

function useCached<T>(load: () => Promise<Cached<T>>, key: string): Cached<T> | undefined {
  const version = useCompletedVersion()
  const [state, setState] = useState<{ key: string; value: Cached<T> } | undefined>()
  useEffect(() => {
    let cancelled = false
    let freshSettled = false
    void overall.readCached<T>(key).then((cached) => {
      if (!cancelled && !freshSettled && cached) setState({ key, value: cached })
    })
    if (version === undefined) {
      return () => {
        cancelled = true
      }
    }
    void load().then((value) => {
      freshSettled = true
      if (!cancelled) setState({ key, value })
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version])
  return state?.key === key ? state.value : undefined
}

export const useOverall = () => useCached(() => overall.fetchOverall(), 'overall')
export const usePlayerHistory = (id: string) => useCached(() => overall.fetchPlayerHistory(id), `history:${id}`)
export const usePlayerGroups = (id: string) => useCached(() => overall.fetchPlayerGroups(id), `groups:${id}`)

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000))
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return `${d} day${d === 1 ? '' : 's'} ago`
}
