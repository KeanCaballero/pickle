import { useCallback, useEffect, useState } from 'react'
import {
  applyMatchKudos,
  kudosGivenForMatch,
  summarizePlayerKudos,
  type KudosRecord,
  type KudosTagId,
} from '../domain/kudos'
import { supabase } from '../lib/supabase'

const STORAGE_KEY = 'pickle.kudos.v1'
const KUDOS_EVENT = 'pickle:kudos-change'

function loadKudos(): KudosRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as KudosRecord[]) : []
  } catch {
    return []
  }
}

function saveKudos(records: readonly KudosRecord[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
  window.dispatchEvent(new Event(KUDOS_EVENT))
}

function mergeKudos(local: readonly KudosRecord[], remote: readonly KudosRecord[]): KudosRecord[] {
  const byId = new Map<string, KudosRecord>()
  for (const r of local) byId.set(r.id, r)
  for (const r of remote) byId.set(r.id, r)
  return [...byId.values()]
}

let kudosSubCount = 0
let stopKudosSub: (() => void) | null = null

function retainKudosRealtime(): () => void {
  const sb = supabase
  if (!sb || !navigator.onLine) return () => {}
  kudosSubCount += 1
  if (kudosSubCount === 1) {
    let live = true
    const refresh = () => {
      void sb
        .from('player_kudos')
        .select('id,match_id,from_id,to_id,tag_id,created_at')
        .order('created_at', { ascending: false })
        .limit(500)
        .then(({ data }) => {
          if (!live || !data) return
          const remote: KudosRecord[] = (data as {
            id: string
            match_id: string
            from_id: string
            to_id: string
            tag_id: string
            created_at: string
          }[]).map((r) => ({
            id: r.id,
            matchId: r.match_id,
            fromId: r.from_id,
            toId: r.to_id,
            tagId: r.tag_id as KudosTagId,
            createdAt: r.created_at,
          }))
          const merged = mergeKudos(loadKudos(), remote)
          saveKudos(merged)
        })
    }
    refresh()
    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleRefresh = () => {
      if (debounceTimer !== null) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        refresh()
      }, 400)
    }
    const channel = sb
      .channel(`pickle-kudos:${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'player_kudos' }, scheduleRefresh)
      .subscribe()
    stopKudosSub = () => {
      live = false
      if (debounceTimer !== null) clearTimeout(debounceTimer)
      void sb.removeChannel(channel)
    }
  }
  return () => {
    kudosSubCount = Math.max(0, kudosSubCount - 1)
    if (kudosSubCount === 0 && stopKudosSub) {
      stopKudosSub()
      stopKudosSub = null
    }
  }
}

export function useKudos() {
  const [records, setRecords] = useState<KudosRecord[]>(() => loadKudos())

  useEffect(() => {
    setRecords(loadKudos())
    const sync = () => setRecords(loadKudos())
    window.addEventListener(KUDOS_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(KUDOS_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  useEffect(() => retainKudosRealtime(), [])

  const summaryFor = useCallback((playerId: string) => summarizePlayerKudos(records, playerId), [records])
  const givenFor = useCallback((matchId: string, fromId: string) => kudosGivenForMatch(records, matchId, fromId), [records])

  const giveKudos = useCallback((matchId: string, fromId: string, toId: string, tags: readonly KudosTagId[]) => {
    const now = new Date().toISOString()
    const cur = loadKudos()
    const next = applyMatchKudos(cur, { matchId, fromId, toId, tags, createdAt: now })
    saveKudos(next)

    if (supabase && navigator.onLine) {
      const added = next.filter((r) => r.matchId === matchId && r.fromId === fromId && r.toId === toId)
      void supabase
        .from('player_kudos')
        .delete()
        .eq('match_id', matchId)
        .eq('from_id', fromId)
        .eq('to_id', toId)
        .then(async ({ error }) => {
          if (error || added.length === 0) return
          await supabase!
            .from('player_kudos')
            .insert(
              added.map((r) => ({
                id: r.id,
                match_id: r.matchId,
                from_id: r.fromId,
                to_id: r.toId,
                tag_id: r.tagId,
                created_at: r.createdAt,
              })),
            )
        })
    }
  }, [])

  return { records, summaryFor, givenFor, giveKudos }
}
