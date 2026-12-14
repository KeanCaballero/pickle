import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { lazy, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LoadError } from '../../src/components/LoadError'

const Boom = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')))
const tree = (key: string, child: React.ReactNode, onRetry?: () => void) => (
  <LoadError resetKey={key} onRetry={onRetry}><Suspense fallback={null}>{child}</Suspense></LoadError>
)

describe('LoadError (M9 Part 4)', () => {
  let quiet: ReturnType<typeof vi.spyOn>
  beforeEach(() => { quiet = vi.spyOn(console, 'error').mockImplementation(() => {}) })
  afterEach(() => { quiet.mockRestore(); vi.restoreAllMocks() })

  it('offline: says your games are saved, with Reload', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const onRetry = vi.fn()
    render(tree('/a', <Boom />, onRetry))
    expect(await screen.findByRole('heading', { name: "You're offline" })).toBeInTheDocument()
    expect(screen.getByText('Your games are saved and will sync.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('online: says the screen could not load', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    render(tree('/a', <Boom />))
    expect(await screen.findByRole('heading', { name: "Couldn't load this screen" })).toBeInTheDocument()
    expect(screen.getByText('PICKLE may have just updated.')).toBeInTheDocument()
  })

  it('clears the error when resetKey changes', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    const { rerender } = render(tree('/a', <Boom />))
    await screen.findByRole('heading', { name: "Couldn't load this screen" })
    rerender(tree('/b', <p>Rankings page</p>))
    expect(await screen.findByText('Rankings page')).toBeInTheDocument()
  })
})
