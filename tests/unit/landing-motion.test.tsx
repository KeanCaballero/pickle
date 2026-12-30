import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import { LandingPage } from '../../src/pages/LandingPage'

beforeAll(() => {
  window.matchMedia ??= ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  globalThis.IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return [] }
    root = null
    rootMargin = ''
    thresholds = []
  } as unknown as typeof IntersectionObserver
})

describe('Task 4: Flagship LandingPage interactive sections & M15-M31 showcase', () => {
  it('renders M15-M31 flagship Bento features and interactive Scorer/Spectator toggle', async () => {
    const user = userEvent.setup()
    const { unmount } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )

    // M15-M31 flagship bento cards
    expect(screen.getByRole('heading', { name: 'Tournaments' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Voice announcer' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Visual FX & share cards' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Kudos & hall of fame' })).toBeInTheDocument()

    // Interactive Scorer / Spectator split toggle
    const spectatorTab = screen.getByRole('tab', { name: /sideline spectator/i })
    await user.click(spectatorTab)
    expect(spectatorTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/you’re watching/i)).toBeInTheDocument()

    const scorerTab = screen.getByRole('tab', { name: /live scorer/i })
    await user.click(scorerTab)
    expect(scorerTab).toHaveAttribute('aria-selected', 'true')

    expect(() => unmount()).not.toThrow()
  })
})
