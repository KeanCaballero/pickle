import { render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../../src/app/App'
import { createLocalPlayer } from '../../src/db/repo'
import { db } from '../../src/db/schema'
import { buzz, VIBRATE_KEY } from '../../src/lib/vibration'
import { useWakeLock } from '../../src/lib/wakeLock'

const nav = navigator as unknown as Record<string, unknown>
const original = { wakeLock: Object.getOwnPropertyDescriptor(navigator, 'wakeLock'), vibrate: Object.getOwnPropertyDescriptor(navigator, 'vibrate') }
const setNav = (key: 'wakeLock' | 'vibrate', value: unknown) => Object.defineProperty(navigator, key, { value, configurable: true, writable: true })

beforeEach(() => localStorage.clear())
afterEach(() => {
  for (const k of ['wakeLock', 'vibrate'] as const) {
    const d = original[k]
    if (d) Object.defineProperty(navigator, k, d)
    else delete nav[k]
  }
})

describe('wake lock (M9 Part 2)', () => {
  it('holds a screen wake lock while active, re-requests on return, releases on unmount', async () => {
    const release = vi.fn().mockResolvedValue(undefined)
    const request = vi.fn().mockResolvedValue({ release })
    setNav('wakeLock', { request })
    const { unmount } = renderHook(() => useWakeLock(true))
    await waitFor(() => expect(request).toHaveBeenCalledWith('screen'))
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2))
    unmount()
    await waitFor(() => expect(release).toHaveBeenCalled())
  })

  it('a refused or missing wake lock does not throw', async () => {
    setNav('wakeLock', { request: vi.fn().mockRejectedValue(new Error('battery')) })
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow()
    setNav('wakeLock', undefined)
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow()
  })
})

describe('vibration (M9 Part 2)', () => {
  it('buzz respects the setting', () => {
    const vibrate = vi.fn()
    setNav('vibrate', vibrate)
    buzz(12)
    expect(vibrate).toHaveBeenCalledWith(12)
    localStorage.setItem(VIBRATE_KEY, '0')
    vibrate.mockClear()
    buzz(12)
    expect(vibrate).not.toHaveBeenCalled()
  })

  async function openMe() {
    await Promise.all(db.tables.map((t) => t.clear()))
    const p = await createLocalPlayer(db, { display_name: 'Kean', avatar: '🥒', pin: '123456' })
    localStorage.setItem('pickle.session.player_id', p.id)
    render(<MemoryRouter initialEntries={['/me']}><AppRoutes /></MemoryRouter>)
    await screen.findByRole('heading', { name: 'Appearance' }, { timeout: 30_000 })
  }

  it('Me shows the vibration switch where the phone can vibrate, and turning it off is saved', { timeout: 60_000 }, async () => {
    setNav('vibrate', vi.fn())
    await openMe()
    const sw = screen.getByRole('switch', { name: 'Vibrate on each point' })
    expect(sw).toBeChecked()
    await userEvent.setup().click(sw)
    expect(sw).not.toBeChecked()
    expect(localStorage.getItem(VIBRATE_KEY)).toBe('0')
  })

  it('Me hides the vibration switch where the phone cannot vibrate (iPhone)', { timeout: 60_000 }, async () => {
    delete nav.vibrate
    await openMe()
    expect(screen.queryByRole('switch', { name: 'Vibrate on each point' })).toBeNull()
  })
})
