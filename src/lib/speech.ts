/**
 * Speaks text with the phone's built-in voice. Sound goes wherever the phone's
 * audio goes, so a paired Bluetooth speaker announces it.
 */
import { useCallback, useState } from 'react'

const KEY = 'pickle.announcer'

export function speak(text: string) {
  const synth = (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return
  synth.cancel() // a new call replaces one still being read out
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  synth.speak(u)
}

/** The scoring phone's speaker toggle: off until turned on, remembered per phone. */
export function useAnnouncerSetting(): [boolean, () => void] {
  const [on, setOn] = useState(() => localStorage.getItem(KEY) === 'on')
  const toggle = useCallback(() => {
    const now = !on
    localStorage.setItem(KEY, now ? 'on' : 'off')
    if (now) speak('Announcer on') // the tap also unlocks speech on iPhone
    setOn(now)
  }, [on])
  return [on, toggle]
}
