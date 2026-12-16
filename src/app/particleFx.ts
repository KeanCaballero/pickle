import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useState } from 'react'
import { db, type PlayerRow } from '../db/schema'
import type { BadgeRarity, ProfileAura } from '../domain/achievements'
import {
  fxRarityOf,
  resolveEquippedFx,
  type FxUnlockContext,
  type ParticleFxId,
} from '../domain/particleFx'
import { supabase } from '../lib/supabase'

const storageKey = (playerId: string) => `pickle.fx.v1.${playerId}`
const FX_EVENT = 'pickle:fx-change'

function loadFx(playerId: string): ParticleFxId | 'none' | null {
  if (!playerId) return null
  const val = localStorage.getItem(storageKey(playerId))
  return val ? (val as ParticleFxId | 'none') : null
}

const fxSubs = new Map<string, { count: number; stop: () => void }>()

function retainFxRealtime(id: string): () => void {
  const sb = supabase
  if (!id || !sb || !navigator.onLine) return () => {}
  let entry = fxSubs.get(id)
  if (!entry) {
    let live = true
    const applyRemote = (remote: string | null | undefined) => {
      if (!live || !remote) return
      localStorage.setItem(storageKey(id), remote)
      window.dispatchEvent(new Event(FX_EVENT))
      void db.players.update(id, { equipped_fx: remote }).catch(() => {})
    }
    void sb
      .from('players')
      .select('equipped_fx')
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => applyRemote((data as { equipped_fx?: string | null } | null)?.equipped_fx))
    const channel = sb
      .channel(`pickle-fx:${id}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'players', filter: `id=eq.${id}` },
        (payload) => applyRemote((payload.new as { equipped_fx?: string | null } | null)?.equipped_fx),
      )
      .subscribe()
    entry = {
      count: 0,
      stop: () => {
        live = false
        void sb.removeChannel(channel)
      },
    }
    fxSubs.set(id, entry)
  }
  entry.count += 1
  return () => {
    const cur = fxSubs.get(id)
    if (!cur) return
    cur.count -= 1
    if (cur.count <= 0) {
      cur.stop()
      fxSubs.delete(id)
    }
  }
}

export function useEquippedFx(playerId: string | undefined, auraOrCtx: ProfileAura | FxUnlockContext) {
  const id = playerId ?? ''
  const [raw, setRaw] = useState<ParticleFxId | 'none' | null>(() => loadFx(id))
  const dbPlayer = useLiveQuery(() => (id ? db.players.get(id) : undefined), [id])

  useEffect(() => {
    setRaw(loadFx(id))
    const sync = () => setRaw(loadFx(id))
    window.addEventListener(FX_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(FX_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [id])

  useEffect(() => retainFxRealtime(id), [id])

  const effectiveRaw = raw ?? ((dbPlayer?.equipped_fx as ParticleFxId | 'none' | undefined) ?? null)
  const activeFx = resolveEquippedFx(effectiveRaw, auraOrCtx)

  const setEquippedFx = useCallback(
    (next: ParticleFxId | 'none') => {
      if (!id) return
      localStorage.setItem(storageKey(id), next)
      window.dispatchEvent(new Event(FX_EVENT))
      void db.players.update(id, { equipped_fx: next }).catch(() => {})
      if (supabase && navigator.onLine) {
        void supabase
          .from('players')
          .update({ equipped_fx: next })
          .eq('id', id)
          .then(() => {}, () => {})
      }
    },
    [id],
  )

  return { equippedId: effectiveRaw, activeFx, setEquippedFx }
}

export interface PlayerFxProfile {
  fxId: ParticleFxId | null
  rarity: BadgeRarity | null
  /** True when the player explicitly selected "Turn off FX". */
  explicitNone?: boolean
}

/**
 * Top-N equipped VFX + rarity profile map for Rankings banner flex (M26/M27).
 * Reads local Dexie + localStorage immediately and batch-hydrates equipped_fx
 * from Supabase for online players so Overall rankings flex live VFX too.
 */
export function usePlayersFxProfiles(playerIds: readonly string[], limit = 10): Map<string, PlayerFxProfile> {
  const capped = playerIds.slice(0, limit)
  const key = capped.join(',')
  const [remote, setRemote] = useState<Record<string, ParticleFxId | 'none'>>({})
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const bump = () => setTick((n) => n + 1)
    window.addEventListener(FX_EVENT, bump)
    window.addEventListener('storage', bump)
    return () => {
      window.removeEventListener(FX_EVENT, bump)
      window.removeEventListener('storage', bump)
    }
  }, [])

  useEffect(() => {
    const sb = supabase
    if (!capped.length || !sb || !navigator.onLine) return
    let live = true
    void sb
      .from('players')
      .select('id, equipped_fx')
      .in('id', capped)
      .then(({ data }) => {
        if (!live || !data) return
        const next: Record<string, ParticleFxId | 'none'> = {}
        for (const row of data as { id: string; equipped_fx?: string | null }[]) {
          if (row.equipped_fx) next[row.id] = row.equipped_fx as ParticleFxId | 'none'
        }
        setRemote(next)
      })
    return () => {
      live = false
    }
  }, [key])

  const players = useLiveQuery(
    () => (capped.length ? db.players.bulkGet([...capped]) : Promise.resolve([] as (PlayerRow | undefined)[])),
    [key, tick],
    [] as (PlayerRow | undefined)[],
  )

  const byId = new Map<string, PlayerRow>()
  for (const p of players ?? []) {
    if (p) byId.set(p.id, p)
  }

  const map = new Map<string, PlayerFxProfile>()
  for (const id of capped) {
    const local = loadFx(id)
    const dbVal = byId.get(id)?.equipped_fx as ParticleFxId | 'none' | undefined
    const raw = local ?? remote[id] ?? dbVal ?? null
    if (raw === 'none') {
      map.set(id, { fxId: null, rarity: null, explicitNone: true })
      continue
    }
    if (!raw) continue
    const rarity = fxRarityOf(raw)
    if (rarity) map.set(id, { fxId: raw, rarity })
  }
  return map
}

/** Subtle avatar tier ring map for Rankings and Activity (from local DB + localStorage). */
export function usePlayersFxMap(playerIds: readonly string[]): Map<string, BadgeRarity> {
  const key = playerIds.join(',')
  const players = useLiveQuery(
    () => (playerIds.length ? db.players.bulkGet([...playerIds]) : Promise.resolve([] as (PlayerRow | undefined)[])),
    [key],
    [] as (PlayerRow | undefined)[],
  )
  const map = new Map<string, BadgeRarity>()
  for (const p of players ?? []) {
    if (!p) continue
    const raw = loadFx(p.id) ?? (p.equipped_fx as ParticleFxId | 'none' | undefined) ?? null
    const rarity = fxRarityOf(raw)
    if (rarity) map.set(p.id, rarity)
  }
  return map
}
