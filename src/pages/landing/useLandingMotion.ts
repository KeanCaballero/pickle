/**
 * Unified Lenis + GSAP ScrollTrigger choreography for the flagship landing page.
 * Single RAF loop via gsap.ticker; completely disabled under prefers-reduced-motion;
 * full teardown on unmount so Lenis never affects in-app PWA routes.
 */
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { useEffect, type RefObject } from 'react'
import { reducedMotion } from './motion'

let registered = false

export function useLandingMotion(
  rootRef: RefObject<HTMLElement | null>,
  scrollRef: RefObject<number>,
) {
  useEffect(() => {
    const root = rootRef.current
    if (!root || reducedMotion() || typeof ResizeObserver === 'undefined') return
    if (!registered) {
      gsap.registerPlugin(ScrollTrigger)
      registered = true
    }

    const lenis = new Lenis({
      autoRaf: false,
      lerp: 0.1,
      smoothWheel: true,
      syncTouch: false,
    })

    const onScroll = () => {
      ScrollTrigger.update()
      const maxScroll = Math.max(1, window.innerHeight)
      scrollRef.current = Math.min(1, Math.max(0, window.scrollY / maxScroll))
    }
    lenis.on('scroll', onScroll)

    const tick = (time: number) => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)

    const onHashClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null
      if (!target) return
      const id = target.getAttribute('href')
      if (!id || id === '#' || id === '#main') return
      const dest = document.querySelector(id)
      if (!dest) return
      e.preventDefault()
      history.replaceState(null, '', id)
      lenis.scrollTo(dest as HTMLElement, { offset: -80 })
    }
    root.addEventListener('click', onHashClick)

    const ctx = gsap.context(() => {
      // 1. Hero kinetic entrance
      const heroItems = root.querySelectorAll('[data-hero-stagger]')
      if (heroItems.length) {
        gsap.fromTo(
          heroItems,
          { y: 24, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.72, stagger: 0.08, ease: 'power3.out', clearProps: 'transform,opacity' },
        )
      }

      // 2. Scroll-scrubbed tagline word reveal (starts at 0.58 to preserve WCAG AA contrast)
      const tagline = root.querySelector('[data-scrub-tagline]')
      const words = root.querySelectorAll('[data-scrub-word]')
      if (tagline && words.length) {
        gsap.fromTo(
          words,
          { opacity: 0.58 },
          {
            opacity: 1,
            stagger: 0.05,
            ease: 'none',
            scrollTrigger: {
              trigger: tagline,
              start: 'top 82%',
              end: 'bottom 45%',
              scrub: 0.6,
            },
          },
        )
      }

      // 3. Batched Bento & section reveals
      const cards = root.querySelectorAll('[data-bento-card]')
      if (cards.length) {
        gsap.set(cards, { y: 22, opacity: 0 })
        ScrollTrigger.batch(cards, {
          start: 'top 88%',
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              y: 0,
              opacity: 1,
              duration: 0.55,
              stagger: 0.07,
              ease: 'power3.out',
              overwrite: true,
              clearProps: 'transform,opacity',
            }),
        })
      }
    }, root)

    return () => {
      root.removeEventListener('click', onHashClick)
      ctx.revert()
      gsap.ticker.remove(tick)
      lenis.off('scroll', onScroll)
      lenis.destroy()
    }
  }, [rootRef, scrollRef])
}
