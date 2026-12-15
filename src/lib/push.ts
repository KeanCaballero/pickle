/**
 * Turn alerts on this device (M7): Web Push subscription, per-type choices,
 * test alert. The server decides who to alert (push-dispatch); this file only
 * registers the device. State is mirrored in localStorage so every screen
 * (Profile, Home card) agrees without a network call.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { isDemoMode } from './env'
import { supabase } from './supabase'

/** Public half of the VAPID pair (scripts/make-vapid-keys.mjs). Not a secret. */
export const VAPID_PUBLIC_KEY = 'BL64VzaBExZ4fR6kuydNdKsaWxW5sQ2nVg8GJ9gA09tjbb3NrclpmSB7A-1T0Qu_6yQgE74NKM8JAWS59RX7j1U'

export interface AlertPrefs { court: boolean; next: boolean; session: boolean; organizer: boolean; reminder: boolean; games: boolean; kudos: boolean }
export const ALL_ALERTS: AlertPrefs = { court: true, next: true, session: true, organizer: true, reminder: true, games: true, kudos: true }

/**
 * ok: can turn on here. install: iPhone/iPad Safari, needs Add to Home Screen
 * first. unsupported: this browser has no web alerts. demo: no server.
 */
export type AlertSupport = 'ok' | 'install' | 'unsupported' | 'demo'

const KEY = 'pickle.alerts'
const CHANGED = 'pickle-alerts-changed'

interface Stored { on: boolean; prefs: AlertPrefs }
function read(): Stored {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null
    return s ? { on: !!s.on, prefs: { ...ALL_ALERTS, ...s.prefs } } : { on: false, prefs: ALL_ALERTS }
  } catch {
    return { on: false, prefs: ALL_ALERTS }
  }
}
/** This device's saved alert choices; types added later read as on. */
export const readStoredAlerts = (): Stored => read()
let cache = read()
function write(s: Stored) {
  localStorage.setItem(KEY, JSON.stringify(s))
  cache = s
  window.dispatchEvent(new Event(CHANGED))
}
function subscribeStore(cb: () => void) {
  const on = () => { cache = read(); cb() }
  window.addEventListener(CHANGED, cb)
  window.addEventListener('storage', on)
  return () => { window.removeEventListener(CHANGED, cb); window.removeEventListener('storage', on) }
}

export const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function alertSupport(): AlertSupport {
  if (isDemoMode) return 'demo'
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (can) return 'ok'
  return isIos() ? 'install' : 'unsupported'
}

const keyBytes = (b64: string) => {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

async function register(sub: PushSubscription, prefs: AlertPrefs): Promise<string | null> {
  const j = sub.toJSON()
  const { error } = await supabase!.rpc('push_subscribe', {
    p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth,
    p_court: prefs.court, p_next: prefs.next, p_session: prefs.session, p_organizer: prefs.organizer, p_reminder: prefs.reminder,
    p_games: prefs.games, p_kudos: prefs.kudos,
  })
  return error ? "Couldn't save your alerts. Check your connection and try again." : null
}

const BLOCKED = 'Alerts are blocked for PICKLE in this browser. The guide shows how to allow them.'
const OFFLINE = "You're offline. Turning alerts on needs a connection."

/** Asks permission (needs a tap), subscribes and saves this device. Returns an error message or null. */
export async function turnOnAlerts(prefs: AlertPrefs = read().prefs): Promise<string | null> {
  if (alertSupport() !== 'ok') return "This browser can't show alerts. The guide shows what works."
  if (!navigator.onLine) return OFFLINE
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return BLOCKED
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) as BufferSource }))
    const error = await register(sub, prefs)
    if (error) return error
  } catch {
    return "Couldn't turn alerts on in this browser. Try again, or see the guide."
  }
  write({ on: true, prefs })
  return null
}

export async function setAlertPrefs(prefs: AlertPrefs): Promise<string | null> {
  const s = read()
  if (s.on) {
    if (!navigator.onLine) return "You're offline. Changing alerts needs a connection."
    const sub = await currentSubscription()
    if (sub) {
      const error = await register(sub, prefs)
      if (error) return error
    }
  }
  write({ ...s, prefs })
  return null
}

/** Turns this device's alerts off (also on Switch player). Best effort offline. */
export async function turnOffAlerts(): Promise<void> {
  if (!isDemoMode) {
    try {
      const sub = await currentSubscription()
      if (sub) {
        await supabase!.rpc('push_unsubscribe', { p_endpoint: sub.endpoint })
        await sub.unsubscribe()
      }
    } catch {
      // offline: the device stops receiving anyway once unsubscribed; the server drops it on the next send
    }
  }
  write({ ...read(), on: false })
}

export async function sendTestAlert(): Promise<string | null> {
  if (!navigator.onLine) return "You're offline. The test needs a connection."
  const sub = await currentSubscription()
  if (!sub) return 'Alerts are off on this device.'
  const { data, error } = await supabase!.functions.invoke<{ sent: number }>('push-dispatch', { body: { test: true, endpoint: sub.endpoint } })
  if (error || !data?.sent) return "The test alert didn't go through. Turn alerts off and on, then try again."
  return null
}

/** This device's alert state, shared by every screen. */
export function useAlerts() {
  const state = useSyncExternalStore(subscribeStore, () => cache)
  const [support] = useState(alertSupport)
  // Permission revoked in the browser's settings, or the subscription is gone: show Off.
  useEffect(() => {
    if (!state.on || support !== 'ok') return
    if (Notification.permission !== 'granted') { write({ ...state, on: false }); return }
    void currentSubscription().then((s) => { if (!s) write({ ...read(), on: false }) })
  }, [state, support])
  const turnOn = useCallback(() => turnOnAlerts(state.prefs), [state.prefs])
  return { support, on: state.on, prefs: state.prefs, turnOn, turnOff: turnOffAlerts, setPrefs: setAlertPrefs, test: sendTestAlert }
}
