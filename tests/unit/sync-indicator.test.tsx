import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SyncIndicatorView, useJustSynced } from '../../src/ui/SyncIndicator'
import type { SyncState } from '../../src/sync/engine'
import { renderHook } from '@testing-library/react'

const view = (p: Partial<Parameters<typeof SyncIndicatorView>[0]>) =>
  render(
    <MemoryRouter>
      <SyncIndicatorView demo={false} online sync={'idle' as SyncState} pending={0} justSynced={false} playerId="p1" {...p} />
    </MemoryRouter>,
  )

afterEach(() => vi.useRealTimers())

describe('sync indicator (M9)', () => {
  it('says nothing in demo mode (the demo banner already does)', () => {
    const { container } = view({ demo: true, online: false, pending: 3 })
    expect(container).toBeEmptyDOMElement()
  })

  it('offline with changes waiting', () => {
    view({ online: false, pending: 3 })
    expect(screen.getByRole('status')).toHaveTextContent('Offline · 3 changes waiting')
  })

  it('offline with one change, and with nothing waiting', () => {
    const { unmount } = view({ sync: 'offline', pending: 1 })
    expect(screen.getByRole('status')).toHaveTextContent('Offline · 1 change waiting')
    unmount()
    view({ online: false, pending: 0 })
    expect(screen.getByRole('status')).toHaveTextContent('Offline · all saved')
  })

  it('signed out on the server: a link to sign in again', () => {
    view({ sync: 'auth', pending: 2 })
    expect(screen.getByRole('link', { name: 'Sign in again to sync' })).toHaveAttribute('href', '/login/p1')
  })

  it('sync error never claims to be synced', () => {
    view({ sync: 'error', pending: 0, justSynced: true })
    expect(screen.getByRole('status')).toHaveTextContent('Sync paused · saved on this device')
  })

  it('pending changes while online', () => {
    view({ pending: 2, sync: 'syncing' })
    expect(screen.getByRole('status')).toHaveTextContent('Syncing 2 changes…')
  })

  it('just synced, then quiet', () => {
    const { unmount } = view({ justSynced: true })
    expect(screen.getByRole('status')).toHaveTextContent('Synced just now')
    unmount()
    const { container } = view({})
    expect(container).toBeEmptyDOMElement()
  })

  it('justSynced turns on when pending drops to 0 online, and off after 3 seconds', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ pending, online }) => useJustSynced(pending, online), { initialProps: { pending: 2, online: true } })
    expect(result.current).toBe(false)
    rerender({ pending: 0, online: true })
    expect(result.current).toBe(true)
    act(() => { vi.advanceTimersByTime(3000) })
    expect(result.current).toBe(false)
  })

  it('justSynced stays off when the count drops while offline', () => {
    const { result, rerender } = renderHook(({ pending, online }) => useJustSynced(pending, online), { initialProps: { pending: 2, online: false } })
    rerender({ pending: 0, online: false })
    expect(result.current).toBe(false)
  })

  it('justSynced still turns off when the connection flickers during the 3 seconds', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ pending, online }) => useJustSynced(pending, online), { initialProps: { pending: 2, online: true } })
    rerender({ pending: 0, online: true })
    expect(result.current).toBe(true)
    rerender({ pending: 0, online: false })
    rerender({ pending: 0, online: true })
    act(() => { vi.advanceTimersByTime(3000) })
    expect(result.current).toBe(false)
  })
})
