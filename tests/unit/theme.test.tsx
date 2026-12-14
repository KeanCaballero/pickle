import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyTheme, getThemePref, resolveTheme, useTheme, watchSystemTheme } from '../../src/app/theme'

let systemDark = true
let listeners: ((e: { matches: boolean }) => void)[] = []

beforeEach(() => {
  localStorage.clear()
  systemDark = true
  listeners = []
  document.head.innerHTML = '<meta name="theme-color" content="#111311">'
  vi.stubGlobal('matchMedia', (q: string) => ({
    media: q,
    get matches() { return systemDark },
    addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.push(l),
    removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => { listeners = listeners.filter((x) => x !== l) },
  }))
})
afterEach(() => vi.unstubAllGlobals())

const flipSystem = (dark: boolean) => act(() => { systemDark = dark; listeners.forEach((l) => l({ matches: dark })) })

describe('theme preference', () => {
  it('defaults to system and ignores junk', () => {
    expect(getThemePref()).toBe('system')
    localStorage.setItem('pickle.theme', 'neon')
    expect(getThemePref()).toBe('system')
    localStorage.setItem('pickle.theme', 'light')
    expect(getThemePref()).toBe('light')
  })

  it('resolves system from the phone setting', () => {
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('light', true)).toBe('light')
  })

  it('applies data-theme and the browser bar color', () => {
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.querySelector('meta[name=theme-color]')!.getAttribute('content')).toBe('#f3f5f0')
    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.querySelector('meta[name=theme-color]')!.getAttribute('content')).toBe('#111311')
  })

  it('follows the phone live only while on system, and remembers a choice', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current).toMatchObject({ pref: 'system', resolved: 'dark' })
    flipSystem(false)
    expect(result.current.resolved).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')

    act(() => result.current.setPref('dark'))
    expect(localStorage.getItem('pickle.theme')).toBe('dark')
    flipSystem(false)
    expect(result.current.resolved).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('follows the phone on every screen, not only while Me is open (system pref only)', () => {
    const stop = watchSystemTheme()
    applyTheme('system')
    flipSystem(false)
    expect(document.documentElement.dataset.theme).toBe('light')
    localStorage.setItem('pickle.theme', 'dark')
    applyTheme('dark')
    flipSystem(true)
    flipSystem(false)
    expect(document.documentElement.dataset.theme).toBe('dark')
    stop()
  })
})
