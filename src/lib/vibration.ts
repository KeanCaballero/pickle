import { useState } from 'react'

/** '0' = off; anything else or missing = on (vibration defaults on where phones support it). */
export const VIBRATE_KEY = 'pickle.vibrate'

/** iPhones have no navigator.vibrate, so the setting is hidden there. */
export const canVibrate = () => typeof navigator !== 'undefined' && 'vibrate' in navigator && typeof navigator.vibrate === 'function'

const isOn = () => localStorage.getItem(VIBRATE_KEY) !== '0'

export function useVibrationSetting(): [on: boolean, set: (on: boolean) => void] {
  const [on, setOn] = useState(isOn)
  return [on, (next) => { localStorage.setItem(VIBRATE_KEY, next ? '1' : '0'); setOn(next) }]
}

/** A short buzz on a score tap, if the phone can and the player hasn't turned it off. */
export function buzz(ms: number): void {
  if (canVibrate() && isOn()) navigator.vibrate(ms)
}
