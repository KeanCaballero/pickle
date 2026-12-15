import { useCallback, useEffect, useState } from 'react'
import type { ProfileAura } from '../domain/achievements'
import { resolveEquippedFx, type ParticleFxId } from '../domain/particleFx'

const storageKey = (playerId: string) => `pickle.fx.v1.${playerId}`
const FX_EVENT = 'pickle:fx-change'

function loadFx(playerId: string): ParticleFxId | 'none' | null {
  if (!playerId) return null
  const val = localStorage.getItem(storageKey(playerId))
  return val ? (val as ParticleFxId | 'none') : null
}

export function useEquippedFx(playerId: string | undefined, aura: ProfileAura) {
  const id = playerId ?? ''
  const [raw, setRaw] = useState<ParticleFxId | 'none' | null>(() => loadFx(id))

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

  const activeFx = resolveEquippedFx(raw, aura)

  const setEquippedFx = useCallback(
    (next: ParticleFxId | 'none') => {
      if (!id) return
      localStorage.setItem(storageKey(id), next)
      window.dispatchEvent(new Event(FX_EVENT))
    },
    [id],
  )

  return { equippedId: raw, activeFx, setEquippedFx }
}
