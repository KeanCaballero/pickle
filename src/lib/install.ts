/**
 * "Install app": Chrome/Android hand us an install prompt we can show later;
 * elsewhere (iPhone) the row links to the add-to-home-screen steps.
 */
import { useSyncExternalStore } from 'react'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
}

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

/** Call once at start-up, before the browser fires the event. */
export function listenForInstall(): void {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
}

const isInstalled = () => typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches

export function useInstall(): { installed: boolean; canPrompt: boolean; prompt: () => Promise<void> } {
  const canPrompt = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => deferred !== null,
  )
  return {
    installed: isInstalled(),
    canPrompt,
    prompt: async () => {
      const e = deferred
      if (!e) return
      deferred = null
      notify()
      await e.prompt()
    },
  }
}
