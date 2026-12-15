import { useCallback, useEffect, useState } from 'react'
import {
  applyMatchKudos,
  kudosGivenForMatch,
  summarizePlayerKudos,
  type KudosRecord,
  type KudosTagId,
} from '../domain/kudos'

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

  const summaryFor = useCallback((playerId: string) => summarizePlayerKudos(records, playerId), [records])
  const givenFor = useCallback((matchId: string, fromId: string) => kudosGivenForMatch(records, matchId, fromId), [records])

  const giveKudos = useCallback((matchId: string, fromId: string, toId: string, tags: readonly KudosTagId[]) => {
    const cur = loadKudos()
    const next = applyMatchKudos(cur, { matchId, fromId, toId, tags, createdAt: new Date().toISOString() })
    saveKudos(next)
  }, [])

  return { records, summaryFor, givenFor, giveKudos }
}
