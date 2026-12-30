import { render } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import { HeroCourt3D } from '../../src/pages/landing/HeroCourt3D'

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

describe('Task 3: HeroCourt3D graceful fallback', () => {
  it('falls back cleanly to HeroArt when WebGL is unavailable or reduced motion is active', () => {
    const pointerRef = { current: { x: 0, y: 0 } }
    const scrollRef = { current: 0 }
    const { container, unmount } = render(<HeroCourt3D pointerRef={pointerRef} scrollRef={scrollRef} />)
    expect(container.querySelector('[data-animate="hero-court"]')).not.toBeNull()
    expect(container.querySelector('[data-animate="hero-score"]')).not.toBeNull()
    expect(() => unmount()).not.toThrow()
  })
})
