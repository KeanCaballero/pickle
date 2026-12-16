/**
 * Speaks text with the phone's built-in voice (M5 + M26 AAA Courtside Announcer).
 * Sound goes wherever the phone's audio goes, so a paired Bluetooth speaker announces it.
 */
import { useCallback, useEffect, useState } from 'react'
import type { AnnouncerStyle, CourtSfxKind } from '../domain/announcer'
import { playCourtSfx } from './soundFx'

const KEY = 'pickle.announcer'
const CFG_KEY = 'pickle.announcer.cfg.v1'
const CFG_EVENT = 'pickle:announcer-change'

export interface AnnouncerConfig {
  enabled: boolean
  style: AnnouncerStyle
  sfx: boolean
  voiceURI: string
  rate: number
}

const DEFAULT_CONFIG: AnnouncerConfig = {
  enabled: false,
  style: 'hype',
  sfx: true,
  voiceURI: '',
  rate: 1.0,
}

export function loadAnnouncerConfig(): AnnouncerConfig {
  const legacyOn = localStorage.getItem(KEY) === 'on'
  try {
    const raw = localStorage.getItem(CFG_KEY)
    if (!raw) return { ...DEFAULT_CONFIG, enabled: legacyOn }
    const parsed = JSON.parse(raw) as Partial<AnnouncerConfig>
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : legacyOn,
      style: parsed.style === 'referee' || parsed.style === 'hype' || parsed.style === 'chill' ? parsed.style : 'hype',
      sfx: typeof parsed.sfx === 'boolean' ? parsed.sfx : true,
      voiceURI: typeof parsed.voiceURI === 'string' ? parsed.voiceURI : '',
      rate: typeof parsed.rate === 'number' && parsed.rate >= 0.8 && parsed.rate <= 1.3 ? parsed.rate : 1.0,
    }
  } catch {
    return { ...DEFAULT_CONFIG, enabled: legacyOn }
  }
}

function saveAnnouncerConfig(next: AnnouncerConfig) {
  localStorage.setItem(KEY, next.enabled ? 'on' : 'off')
  localStorage.setItem(CFG_KEY, JSON.stringify(next))
  window.dispatchEvent(new Event(CFG_EVENT))
}

export function listAvailableVoices(): SpeechSynthesisVoice[] {
  const synth = (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis
  if (!synth || typeof synth.getVoices !== 'function') return []
  const voices = synth.getVoices()
  const en = voices.filter((v) => v.lang.toLowerCase().startsWith('en'))
  return en.length > 0 ? en : voices
}

export interface SpeakOptions {
  style?: AnnouncerStyle
  voiceURI?: string
  rate?: number
  sfx?: CourtSfxKind | null
  sfxEnabled?: boolean
}

export function speak(text: string, opts?: SpeakOptions) {
  if (opts?.sfx && opts.sfxEnabled !== false) {
    playCourtSfx(opts.sfx)
  }
  const synth = (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return
  synth.cancel() // a new call replaces one still being read out
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  const baseRate = opts?.rate ?? 1.0
  const style = opts?.style ?? 'referee'
  if (style === 'hype') {
    u.rate = Math.min(1.3, baseRate * 1.06)
    u.pitch = 1.08
  } else if (style === 'chill') {
    u.rate = Math.max(0.8, baseRate * 0.94)
    u.pitch = 0.96
  } else {
    u.rate = baseRate
    u.pitch = 1.0
  }
  if (opts?.voiceURI && typeof synth.getVoices === 'function') {
    const match = synth.getVoices().find((v) => v.voiceURI === opts.voiceURI)
    if (match) u.voice = match
  }
  synth.speak(u)
}

/** Full M26 announcer configuration hook, synced across components on the same device. */
export function useAnnouncerConfig() {
  const [config, setConfig] = useState<AnnouncerConfig>(() => loadAnnouncerConfig())

  useEffect(() => {
    const sync = () => setConfig(loadAnnouncerConfig())
    window.addEventListener(CFG_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(CFG_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const update = useCallback((patch: Partial<AnnouncerConfig>) => {
    const cur = loadAnnouncerConfig()
    const next = { ...cur, ...patch }
    saveAnnouncerConfig(next)
    setConfig(next)
    return next
  }, [])

  const toggle = useCallback(() => {
    const cur = loadAnnouncerConfig()
    const next = update({ enabled: !cur.enabled })
    if (next.enabled) {
      speak('Announcer on', {
        style: next.style,
        voiceURI: next.voiceURI,
        rate: next.rate,
        sfx: next.sfx ? 'whistle' : null,
        sfxEnabled: next.sfx,
      })
    }
  }, [update])

  return { config, update, toggle }
}

/** Backwards-compatible M5 toggle hook used by existing tests and callers. */
export function useAnnouncerSetting(): [boolean, () => void] {
  const { config, toggle } = useAnnouncerConfig()
  return [config.enabled, toggle]
}
