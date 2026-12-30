import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import { AppRoutes } from '../../src/app/App'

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

describe('LandingPageClassic backup (/classic)', () => {
  it('renders the classic landing page backup at /classic with Open PICKLE links to /profiles', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/classic']}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/score every rally\.\s*track every rank\./i)
    expect(container.querySelector('[data-landing-variant="classic"]')).not.toBeNull()
    const links = screen.getAllByRole('link', { name: 'Open PICKLE' })
    expect(links.length).toBeGreaterThan(0)
    for (const a of links) expect(a).toHaveAttribute('href', '/profiles')
    expect(screen.getByRole('heading', { name: 'Watch from the sideline.' })).toBeInTheDocument()
  })
})
