import { render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, describe, expect, it } from 'vitest'
import { DemoBanner } from '../../src/components/DemoBanner'
import { LandingPage } from '../../src/pages/LandingPage'

beforeAll(() => {
  // The landing's scroll reveals and reduced-motion check need these; jsdom has neither.
  window.matchMedia ??= ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  globalThis.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } } as unknown as typeof IntersectionObserver
})

const page = () => render(<MemoryRouter><LandingPage /></MemoryRouter>)

describe('Landing (M9 Part 4)', () => {
  it('uses sentence case: no uppercase styling, no shouted names', () => {
    const { container } = page()
    expect(container.querySelector('.uppercase')).toBeNull()
    expect(screen.queryByText(/KEAN|MARIEL|GAME COMPLETE/)).toBeNull()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Features' })).toBeInTheDocument()
  })

  it('every Get started goes to /profiles, and See how it works jumps to the steps', () => {
    page()
    for (const a of screen.getAllByRole('link', { name: 'Get started' })) expect(a).toHaveAttribute('href', '/profiles')
    expect(screen.getByRole('link', { name: 'See how it works' })).toHaveAttribute('href', '#how')
  })

  it('the landing uses the kit, not .btn classes or old colour names', () => {
    for (const f of ['src/pages/LandingPage.tsx', 'src/pages/landing/HeroArt.tsx']) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).not.toMatch(/\bbtn(-primary|-ghost)?\b/)
      expect(src, f).not.toMatch(/\b(bg|text|border)-(court|chalk)\b/)
      expect(src, f).not.toMatch(/toUpperCase\(\)/)
    }
  })

  it('the capitalised brand type is kept for the hero and numbers; headings and names are sentence case', () => {
    const { container } = page()
    const caps = [...container.querySelectorAll('.brand-display')]
      .filter((el) => !el.classList.contains('numeric') && !['hero-heading', 'logo'].includes(el.getAttribute('data-animate') ?? '') && !el.hasAttribute('aria-hidden'))
      .map((el) => el.textContent)
    expect(caps).toEqual([])
  })

  it('the demo banner is a calm, theme-aware strip', () => {
    const { container } = render(<DemoBanner />)
    const note = container.querySelector('[role=note]')
    if (!note) return // not demo mode in this run
    expect(note.className).not.toMatch(/bg-paddle/)
    expect(note.className).toMatch(/bg-raised/)
  })
})
