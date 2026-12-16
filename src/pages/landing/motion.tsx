/**
 * Landing page motion helpers. CSS + IntersectionObserver only, no motion library.
 * Every helper does nothing under prefers-reduced-motion: values show final, nothing moves.
 */
import { useEffect, useRef, useState, type RefObject } from 'react'

export const reducedMotion = () =>
  typeof window === 'undefined' || !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches

const canObserve = () => typeof window !== 'undefined' && 'IntersectionObserver' in window

/** Adds .is-in to every [data-reveal] inside `root` as it scrolls into view. */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current
    if (!el || reducedMotion() || !canObserve()) return
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return
        e.target.classList.add('is-in')
        io.unobserve(e.target)
      }),
      { rootMargin: '0px 0px -8% 0px' },
    )
    el.querySelectorAll('[data-reveal]').forEach((t) => io.observe(t))
    document.documentElement.classList.add('js')
    el.classList.add('reveal-ready')
    return () => io.disconnect()
  }, [root])
}

/** True while the element is on screen (always true where it can't be observed). */
export function useInView<T extends Element>(rootMargin = '0px'): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || !canObserve()) return
    const io = new IntersectionObserver((entries) => setInView(entries.some((e) => e.isIntersecting)), { rootMargin })
    io.observe(el)
    return () => io.disconnect()
  }, [rootMargin])
  return [ref, inView]
}

/** Steps 0..length-1 every `ms` while enabled. Stays at 0 under reduced motion. */
export function useLoop(length: number, ms: number, enabled = true) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!enabled || reducedMotion()) return
    const t = setInterval(() => setI((x) => (x + 1) % length), ms)
    return () => clearInterval(t)
  }, [length, ms, enabled])
  return i
}

/** A number that counts up from `from` to `to` the first time it scrolls into view. */
export function CountUp({ to, from = 0, className }: { to: number; from?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || reducedMotion() || !canObserve()) return
    let raf = 0
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      io.disconnect()
      const t0 = performance.now()
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / 1400)
        el.textContent = String(Math.round(from + (to - from) * (1 - (1 - p) ** 4)))
        if (p < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }, { rootMargin: '0px 0px -10% 0px' })
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [from, to])
  return <span ref={ref} className={className}>{to}</span>
}
