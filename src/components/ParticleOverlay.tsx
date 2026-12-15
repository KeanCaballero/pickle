/**
 * GPU-friendly 60fps procedural Canvas VFX engine for the Profile Card and
 * live mini-canvas swatches in the Pro Locker gallery (M18–M22).
 *
 * - Supports all 17 cosmetics across 4 families (Court, Champion, Prestige, Motion)
 * - Interactive tap/click shockwave bursts + subtle desktop pointer parallax
 * - Automatically pauses when tab is hidden or off-screen
 * - Renders a clean static frame under prefers-reduced-motion (and in jsdom tests)
 */
import { useEffect, useRef } from 'react'
import type { ParticleFxId } from '../domain/particleFx'

export interface FxBurst {
  x: number
  y: number
  seq: number
}

interface Props {
  id: ParticleFxId
  mini?: boolean
  burst?: FxBurst | null
  pointer?: { x: number; y: number } | null
  className?: string
}

interface Pt {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  ph: number
  i: number
}

interface Ripple {
  x: number
  y: number
  p: number
  color?: string
}

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function ParticleOverlay({ id, mini = false, burst = null, pointer = null, className = '' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ripplesRef = useRef<Ripple[]>([])
  const pointerRef = useRef(pointer)
  pointerRef.current = pointer

  useEffect(() => {
    if (!burst) return
    ripplesRef.current.push({ x: burst.x, y: burst.y, p: 0, color: '#cff26b' })
    if (ripplesRef.current.length > 8) ripplesRef.current.shift()
  }, [burst])

  useEffect(() => {
    const cv = canvasRef.current
    if (!cv) return
    let ctx: CanvasRenderingContext2D | null = null
    try {
      ctx = cv.getContext('2d')
    } catch {
      return
    }
    if (!ctx) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    let w = cv.clientWidth || (mini ? 140 : 360)
    let h = cv.clientHeight || (mini ? 64 : 150)

    const resize = () => {
      w = cv.clientWidth || (mini ? 140 : 360)
      h = cv.clientHeight || (mini ? 64 : 150)
      cv.width = Math.max(1, Math.round(w * dpr))
      cv.height = Math.max(1, Math.round(h * dpr))
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    const count = mini ? 9 : 24
    const pts: Pt[] = Array.from({ length: count }, (_, i) => ({
      x: (mini ? 0.1 : 0.36) * w + Math.random() * (mini ? 0.85 : 0.64) * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.9,
      vy: -0.42 - Math.random() * 1.05,
      r: (mini ? 1.1 : 1.5) + Math.random() * (mini ? 1.6 : 2.3),
      ph: Math.random() * Math.PI * 2,
      i,
    }))
    const ball = { x: w * (mini ? 0.55 : 0.74), y: h * 0.36, vx: mini ? 1.1 : 1.65, vy: mini ? 0.85 : 1.25 }
    const bounceRipples: Ripple[] = []

    const draw = (t: number) => {
      ctx!.clearRect(0, 0, w, h)
      const px = pointerRef.current ? (pointerRef.current.x - 0.5) * (mini ? 0 : 12) : 0
      const py = pointerRef.current ? (pointerRef.current.y - 0.5) * (mini ? 0 : 8) : 0
      drawFx(ctx!, id, w, h, t, pts, ball, bounceRipples, mini, px, py)

      // Interactive tap/click shockwave bursts
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rp = ripplesRef.current[i]!
        rp.p += 0.036
        if (rp.p >= 1) {
          ripplesRef.current.splice(i, 1)
          continue
        }
        ctx!.beginPath()
        ctx!.arc(rp.x, rp.y, 6 + rp.p * 54, 0, Math.PI * 2)
        ctx!.strokeStyle = `rgba(207, 242, 107, ${(1 - rp.p) * 0.88})`
        ctx!.lineWidth = 2.2
        ctx!.stroke()
      }
    }

    // Draw one crisp frame immediately (covers reduced-motion + SSR/tests)
    draw(1600)
    if (reducedMotion()) return

    let raf = 0
    let inView = true
    let hidden = document.visibilityState === 'hidden'

    const loop = (t: number) => {
      if (!hidden && inView) draw(t)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    const onVis = () => {
      hidden = document.visibilityState === 'hidden'
    }
    document.addEventListener('visibilitychange', onVis)

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(cv)

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            inView = entries.some((e) => e.isIntersecting)
          })
        : null
    io?.observe(cv)

    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onVis)
      ro?.disconnect()
      io?.disconnect()
    }
  }, [id, mini])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-fx-canvas={id}
      className={`pointer-events-none absolute inset-0 size-full ${className}`}
    />
  )
}

/** Backwards-compatible miniature swatch export for gallery cards. */
export function ParticlePreviewIcon({ id }: { id: ParticleFxId }) {
  return (
    <div className="relative h-14 w-full overflow-hidden rounded-xl bg-page">
      <ParticleOverlay id={id} mini />
    </div>
  )
}

function drawFx(
  ctx: CanvasRenderingContext2D,
  id: ParticleFxId,
  w: number,
  h: number,
  t: number,
  pts: Pt[],
  ball: { x: number; y: number; vx: number; vy: number },
  bounceRipples: Ripple[],
  mini: boolean,
  px: number,
  py: number,
) {
  const leftEdge = mini ? 0.08 * w : 0.42 * w

  switch (id) {
    case 'neon-court': {
      const g = ctx.createRadialGradient(w * 0.82 + px, h * 0.5 + py, 4, w * 0.82, h * 0.5, w * 0.58)
      g.addColorStop(0, 'rgba(207, 242, 107, 0.2)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      const vx = w * (mini ? 0.62 : 0.82) + px * 0.6
      const vy = h * 0.1
      ctx.strokeStyle = 'rgba(207, 242, 107, 0.38)'
      ctx.lineWidth = mini ? 1 : 1.4
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath()
        ctx.moveTo(vx + i * (mini ? 12 : 26), vy)
        ctx.lineTo(w * (mini ? 0.48 : 0.54) + i * (mini ? 34 : 74), h + 8)
        ctx.stroke()
      }
      const kp = 0.08 + 0.08 * Math.sin(t * 0.003)
      ctx.fillStyle = `rgba(207, 242, 107, ${kp})`
      ctx.fillRect(leftEdge, h * 0.44, w - leftEdge, h * 0.24)
      const sy = vy + ((t * 0.028) % Math.max(12, h - vy))
      ctx.beginPath()
      ctx.moveTo(leftEdge, sy)
      ctx.lineTo(w, sy)
      ctx.strokeStyle = 'rgba(207, 242, 107, 0.78)'
      ctx.lineWidth = mini ? 1.3 : 1.8
      ctx.stroke()
      break
    }

    case 'champions-arrival': {
      const sway = Math.sin(t * 0.0014) * (mini ? 10 : 24)
      for (let k = 0; k < 2; k++) {
        const bx = w * (k === 0 ? (mini ? 0.36 : 0.68) : mini ? 0.72 : 0.92) + px * 0.5
        const grad = ctx.createLinearGradient(bx, 0, bx + sway * (k ? -1 : 1), h)
        grad.addColorStop(0, 'rgba(250, 204, 21, 0.34)')
        grad.addColorStop(0.7, 'rgba(250, 204, 21, 0.08)')
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.moveTo(bx - 6, 0)
        ctx.lineTo(bx + 6, 0)
        ctx.lineTo(bx + (mini ? 24 : 52) + sway * (k ? -1 : 1), h)
        ctx.lineTo(bx - (mini ? 24 : 52) + sway * (k ? -1 : 1), h)
        ctx.closePath()
        ctx.fill()
      }
      for (const p of pts.slice(0, mini ? 6 : 14)) {
        p.y += p.vy * 0.75
        if (p.y < -6) {
          p.y = h + 6
          p.x = leftEdge + Math.random() * (w - leftEdge)
        }
        ctx.fillStyle = p.i % 2 ? 'rgba(254, 240, 138, 0.9)' : 'rgba(250, 204, 21, 0.75)'
        ctx.fillRect(p.x, p.y, mini ? 2 : 3, mini ? 2 : 3)
      }
      break
    }

    case 'rally-velocity': {
      const g = ctx.createRadialGradient(w * 0.84, h * 0.4, 4, w * 0.84, h * 0.4, w * 0.55)
      g.addColorStop(0, 'rgba(207, 242, 107, 0.16)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      const arcs = mini ? 2 : 3
      for (let a = 0; a < arcs; a++) {
        const p = ((t * 0.00085) + a * 0.34) % 1
        const x0 = leftEdge
        const y0 = h * (0.86 - a * 0.14)
        const cx = w * (mini ? 0.56 : 0.72) + px * 0.4
        const cy = h * (0.1 + a * 0.16) + py * 0.4
        const x1 = w * 0.96
        const y1 = h * (0.64 - a * 0.18)
        const start = Math.max(0, p - 0.3)
        ctx.beginPath()
        for (let s = start; s <= p; s += 0.025) {
          const u = 1 - s
          const x = u * u * x0 + 2 * u * s * cx + s * s * x1
          const y = u * u * y0 + 2 * u * s * cy + s * s * y1
          if (s === start) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = a === 0 ? 'rgba(207, 242, 107, 0.85)' : 'rgba(93, 174, 59, 0.7)'
        ctx.lineWidth = mini ? 1.6 : 2.3
        ctx.lineCap = 'round'
        ctx.stroke()
        const u = 1 - p
        const bx = u * u * x0 + 2 * u * p * cx + p * p * x1
        const by = u * u * y0 + 2 * u * p * cy + p * p * y1
        ctx.beginPath()
        ctx.arc(bx, by, mini ? 2.6 : 4, 0, Math.PI * 2)
        ctx.fillStyle = '#cff26b'
        ctx.fill()
      }
      break
    }

    case 'emerald-prestige': {
      const r = mini ? 10 : 16
      const dx = r * 1.5
      const dy = r * Math.sqrt(3)
      const sheenX = ((t * 0.065) % (w + 160)) - 80
      for (let x = leftEdge; x < w + r; x += dx) {
        for (let y = -r; y < h + r; y += dy) {
          const ox = Math.round(x / dx) % 2 ? dy / 2 : 0
          const hi = Math.max(0, 1 - Math.abs(x - sheenX) / (mini ? 45 : 76))
          ctx.beginPath()
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i
            const hx = x + Math.cos(a) * (r - 1.8)
            const hy = y + ox + Math.sin(a) * (r - 1.8)
            if (i === 0) ctx.moveTo(hx, hy)
            else ctx.lineTo(hx, hy)
          }
          ctx.closePath()
          ctx.strokeStyle =
            hi > 0.35
              ? `rgba(250, 204, 21, ${0.18 + hi * 0.48})`
              : `rgba(93, 174, 59, ${0.18 + hi * 0.2})`
          ctx.lineWidth = 1.1
          ctx.stroke()
        }
      }
      break
    }

    case 'bounce-theory': {
      const minX = leftEdge + 8
      const maxX = w - 10
      const minY = 10
      const maxY = h - 10
      ball.x += ball.vx
      ball.y += ball.vy
      let hit = false
      if (ball.x < minX || ball.x > maxX) {
        ball.vx *= -1
        ball.x = Math.max(minX, Math.min(maxX, ball.x))
        hit = true
      }
      if (ball.y < minY || ball.y > maxY) {
        ball.vy *= -1
        ball.y = Math.max(minY, Math.min(maxY, ball.y))
        hit = true
      }
      if (hit) bounceRipples.push({ x: ball.x, y: ball.y, p: 0 })
      for (let i = bounceRipples.length - 1; i >= 0; i--) {
        const rp = bounceRipples[i]!
        rp.p += 0.025
        if (rp.p >= 1) {
          bounceRipples.splice(i, 1)
          continue
        }
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, (mini ? 3 : 6) + rp.p * (mini ? 20 : 42), 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(207, 242, 107, ${(1 - rp.p) * 0.85})`
        ctx.lineWidth = mini ? 1.4 : 2
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(ball.x + px * 0.35, ball.y + py * 0.35, mini ? 4.2 : 6.8, 0, Math.PI * 2)
      ctx.fillStyle = '#cff26b'
      ctx.fill()
      break
    }

    case 'solar-embers': {
      const g = ctx.createRadialGradient(w * 0.85 + px, h * 0.25 + py, 4, w * 0.85, h * 0.25, w * 0.62)
      g.addColorStop(0, 'rgba(250, 204, 21, 0.24)')
      g.addColorStop(0.55, 'rgba(255, 122, 47, 0.09)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      for (const p of pts) {
        p.y += p.vy * 0.9
        p.x += Math.sin(t * 0.002 + p.ph) * 0.5
        if (p.y < -8) {
          p.y = h + 6
          p.x = leftEdge + Math.random() * (w - leftEdge)
        }
        const a = Math.max(0.18, Math.min(1, p.y / h))
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - 1.5, p.y + (mini ? 6 : 10))
        ctx.strokeStyle = `rgba(255, 138, 40, ${a * 0.48})`
        ctx.lineWidth = p.r * 0.7
        ctx.lineCap = 'round'
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fillStyle = p.i % 3 === 0 ? `rgba(254, 240, 138, ${a})` : `rgba(250, 180, 35, ${a})`
        ctx.fill()
      }
      break
    }

    case 'plasma-arcs': {
      const g = ctx.createRadialGradient(w * 0.82, h * 0.5, 4, w * 0.82, h * 0.5, w * 0.58)
      g.addColorStop(0, 'rgba(168, 85, 247, 0.26)')
      g.addColorStop(0.6, 'rgba(56, 189, 248, 0.09)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      const bolts = mini ? 2 : 3
      for (let b = 0; b < bolts; b++) {
        ctx.beginPath()
        let x = leftEdge + b * (mini ? 8 : 14)
        let y = h * (0.85 - b * 0.24)
        ctx.moveTo(x, y)
        for (let seg = 0; seg < 6; seg++) {
          x += (w - leftEdge) / 6
          y += Math.sin(t * 0.012 + seg * 2.2 + b * 4) * (mini ? 6 : 13) - (mini ? 2 : 4)
          ctx.lineTo(x, y)
        }
        ctx.strokeStyle = b % 2 === 0 ? 'rgba(192, 132, 252, 0.9)' : 'rgba(56, 189, 248, 0.8)'
        ctx.lineWidth = mini ? 1.4 : 2.1
        ctx.stroke()
      }
      break
    }

    case 'frost-shards': {
      const g = ctx.createRadialGradient(w * 0.84, h * 0.3, 4, w * 0.84, h * 0.3, w * 0.55)
      g.addColorStop(0, 'rgba(56, 189, 248, 0.24)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      for (const p of pts.slice(0, mini ? 6 : 16)) {
        p.y += 0.45
        p.x += Math.sin(t * 0.0015 + p.ph) * 0.35
        if (p.y > h + 10) {
          p.y = -8
          p.x = leftEdge + Math.random() * (w - leftEdge)
        }
        const sz = mini ? 4.5 : 7.5
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(t * 0.001 + p.ph)
        ctx.beginPath()
        ctx.moveTo(0, -sz)
        ctx.lineTo(sz * 0.55, 0)
        ctx.lineTo(0, sz)
        ctx.lineTo(-sz * 0.55, 0)
        ctx.closePath()
        ctx.fillStyle = p.i % 2 === 0 ? 'rgba(186, 230, 253, 0.78)' : 'rgba(56, 189, 248, 0.55)'
        ctx.fill()
        ctx.restore()
      }
      break
    }

    case 'verdant-spores': {
      const g = ctx.createRadialGradient(w * 0.82, h * 0.45, 4, w * 0.82, h * 0.45, w * 0.55)
      g.addColorStop(0, 'rgba(93, 174, 59, 0.22)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      for (const p of pts.slice(0, mini ? 7 : 18)) {
        p.y += p.vy * 0.35
        p.x += Math.sin(t * 0.0015 + p.ph) * 0.45
        if (p.y < -8) {
          p.y = h + 6
          p.x = leftEdge + Math.random() * (w - leftEdge)
        }
        const a = 0.35 + 0.55 * Math.abs(Math.sin(t * 0.002 + p.ph))
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r * 1.1, 0, Math.PI * 2)
        ctx.fillStyle = p.i % 3 === 0 ? `rgba(207, 242, 107, ${a})` : `rgba(74, 222, 128, ${a})`
        ctx.fill()
      }
      break
    }

    case 'prism-nova': {
      const cx = w * (mini ? 0.5 : 0.8) + px * 0.4
      const cy = h * 0.5 + py * 0.4
      const rad = mini ? 18 : 42
      ctx.save()
      ctx.translate(cx, cy)
      for (let k = 0; k < 2; k++) {
        ctx.save()
        ctx.rotate((k ? -1 : 1) * t * 0.00075)
        ctx.beginPath()
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6
          const r = i % 2 === 0 ? rad : rad * 0.45
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        ctx.closePath()
        ctx.strokeStyle = k ? 'rgba(207, 242, 107, 0.65)' : 'rgba(250, 204, 21, 0.85)'
        ctx.lineWidth = mini ? 1.5 : 2
        ctx.stroke()
        ctx.restore()
      }
      ctx.restore()
      break
    }

    case 'tidal-mist': {
      for (let l = 0; l < 2; l++) {
        ctx.beginPath()
        for (let x = leftEdge * 0.6; x <= w; x += 10) {
          const y = h * (0.55 + l * 0.16) + Math.sin(x * 0.022 + t * 0.002 + l * 2) * (mini ? 7 : 14)
          if (x === leftEdge * 0.6) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = l ? 'rgba(56, 189, 248, 0.72)' : 'rgba(168, 85, 247, 0.72)'
        ctx.lineWidth = mini ? 1.8 : 2.6
        ctx.stroke()
      }
      break
    }

    case 'court-sparks': {
      const prog = (t * 0.0008) % 1
      ctx.beginPath()
      ctx.arc(w * (mini ? 0.56 : 0.8), h * 0.48, (mini ? 5 : 10) + prog * (mini ? 18 : 44), 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(207, 242, 107, ${(1 - prog) * 0.8})`
      ctx.lineWidth = 1.8
      ctx.stroke()
      for (const p of pts.slice(0, mini ? 5 : 14)) {
        p.x += 1.8
        p.y -= 0.85
        if (p.x > w + 12 || p.y < -12) {
          p.x = leftEdge + Math.random() * (w - leftEdge) * 0.45
          p.y = h + 6
        }
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - (mini ? 8 : 14), p.y + (mini ? 4 : 7))
        ctx.strokeStyle = 'rgba(207, 242, 107, 0.85)'
        ctx.lineWidth = mini ? 1.5 : 2.1
        ctx.lineCap = 'round'
        ctx.stroke()
      }
      break
    }

    case 'fan-favorite': {
      const g = ctx.createRadialGradient(w * 0.82, h * 0.45, 4, w * 0.82, h * 0.45, w * 0.55)
      g.addColorStop(0, 'rgba(251, 113, 133, 0.22)')
      g.addColorStop(0.6, 'rgba(45, 212, 191, 0.08)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      for (const p of pts.slice(0, mini ? 6 : 16)) {
        p.y += p.vy * 0.65
        if (p.y < -6) {
          p.y = h + 6
          p.x = leftEdge + Math.random() * (w - leftEdge)
        }
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fillStyle = p.i % 2 === 0 ? 'rgba(251, 113, 133, 0.85)' : 'rgba(45, 212, 191, 0.82)'
        ctx.fill()
      }
      break
    }

    case 'rivalry-clash': {
      const midX = w * (mini ? 0.5 : 0.78)
      const midY = h * 0.5
      ctx.beginPath()
      ctx.moveTo(leftEdge, midY - 14)
      ctx.lineTo(midX - 6, midY + Math.sin(t * 0.014) * 5)
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.88)'
      ctx.lineWidth = 2.2
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(w, midY + 14)
      ctx.lineTo(midX + 6, midY - Math.sin(t * 0.014) * 5)
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)'
      ctx.lineWidth = 2.2
      ctx.stroke()
      const pulse = (mini ? 3 : 5) + Math.abs(Math.sin(t * 0.008)) * 4
      ctx.beginPath()
      ctx.arc(midX, midY, pulse, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(254, 240, 138, 0.9)'
      ctx.fill()
      break
    }

    case 'hot-streak': {
      const g = ctx.createLinearGradient(0, h, 0, h * 0.15)
      g.addColorStop(0, 'rgba(239, 68, 68, 0.26)')
      g.addColorStop(0.55, 'rgba(255, 122, 47, 0.12)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      for (let l = 0; l < 2; l++) {
        ctx.beginPath()
        for (let x = leftEdge; x <= w; x += 10) {
          const y = h * (0.72 - l * 0.16) + Math.sin(x * 0.028 - t * 0.003 + l * 2) * (mini ? 7 : 13)
          if (x === leftEdge) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = l ? 'rgba(251, 146, 60, 0.85)' : 'rgba(244, 63, 94, 0.82)'
        ctx.lineWidth = mini ? 1.8 : 2.5
        ctx.stroke()
      }
      break
    }

    case 'crown-fall': {
      for (const p of pts.slice(0, mini ? 6 : 16)) {
        p.y += 0.55
        if (p.y > h + 8) {
          p.y = -8
          p.x = leftEdge + Math.random() * (w - leftEdge)
        }
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(t * 0.002 + p.ph)
        ctx.fillStyle = p.i % 3 === 0 ? 'rgba(207, 242, 107, 0.85)' : 'rgba(250, 204, 21, 0.88)'
        ctx.fillRect(-3, -1.8, 6, 3.6)
        ctx.restore()
      }
      break
    }

    case 'void-aurora': {
      for (let l = 0; l < 3; l++) {
        ctx.beginPath()
        ctx.moveTo(0, h)
        for (let x = 0; x <= w; x += 12) {
          ctx.lineTo(x, h * (0.4 + l * 0.14) + Math.sin(x * 0.017 + t * 0.0015 + l * 1.5) * (mini ? 8 : 16))
        }
        ctx.lineTo(w, h)
        ctx.closePath()
        ctx.fillStyle = ['rgba(52, 211, 153, 0.2)', 'rgba(168, 85, 247, 0.18)', 'rgba(56, 189, 248, 0.13)'][l]!
        ctx.fill()
      }
      for (const p of pts.slice(0, mini ? 6 : 16)) {
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.003 + p.ph))
        ctx.fillStyle = `rgba(233, 213, 255, ${tw})`
        ctx.fillRect(p.x, p.y, 2, 2)
      }
      break
    }

    case 'carbon-elite': {
      const step = mini ? 10 : 14
      const sheenX = ((t * 0.06) % (w + 160)) - 80
      for (let x = leftEdge; x < w + step; x += step) {
        const hi = Math.max(0, 1 - Math.abs(x - sheenX) / (mini ? 40 : 72))
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x - h * 0.45, h)
        ctx.strokeStyle = `rgba(244, 241, 232, ${0.06 + hi * 0.24})`
        ctx.lineWidth = mini ? 2 : 3
        ctx.stroke()
      }
      break
    }

    case 'holo-signature': {
      const shift = ((t * 0.055) % (w + 180)) - 90
      const colors = ['rgba(207, 242, 107, 0.24)', 'rgba(56, 189, 248, 0.22)', 'rgba(192, 132, 252, 0.22)', 'rgba(250, 204, 21, 0.24)']
      for (let i = 0; i < colors.length; i++) {
        const x = leftEdge * 0.7 + shift + i * (mini ? 16 : 28)
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x - h * 0.55, h)
        ctx.strokeStyle = colors[i]!
        ctx.lineWidth = mini ? 10 : 18
        ctx.stroke()
      }
      break
    }

    case 'impact-frame': {
      const cx = w * (mini ? 0.56 : 0.8) + px * 0.4
      const cy = h * 0.5 + py * 0.4
      const rays = mini ? 10 : 16
      const pulse = 0.55 + 0.45 * Math.sin(t * 0.006)
      for (let i = 0; i < rays; i++) {
        const a = (Math.PI * 2 * i) / rays + t * 0.0003
        const inner = (mini ? 10 : 20) + (i % 2) * (mini ? 4 : 8)
        const outer = (mini ? 30 : 68) + (i % 3) * (mini ? 6 : 14)
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer)
        ctx.strokeStyle = i % 3 === 0 ? `rgba(255, 122, 47, ${0.75 * pulse})` : `rgba(207, 242, 107, ${0.65 * pulse})`
        ctx.lineWidth = mini ? 1.3 : 2
        ctx.lineCap = 'round'
        ctx.stroke()
      }
      break
    }

    case 'rank-override': {
      const cols = mini ? 3 : 5
      for (let c = 0; c < cols; c++) {
        const cx = leftEdge + ((c + 0.5) / cols) * (w - leftEdge)
        const cy = h - (((t * 0.04) + c * 32) % (h + 24))
        const sz = mini ? 5 : 9
        ctx.beginPath()
        ctx.moveTo(cx - sz, cy + sz * 0.6)
        ctx.lineTo(cx, cy - sz * 0.5)
        ctx.lineTo(cx + sz, cy + sz * 0.6)
        ctx.strokeStyle = c % 2 === 0 ? 'rgba(250, 204, 21, 0.82)' : 'rgba(207, 242, 107, 0.72)'
        ctx.lineWidth = mini ? 1.5 : 2.2
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.stroke()
      }
      break
    }

    case 'stadium-spotlight': {
      const sway = Math.sin(t * 0.0012) * (mini ? 12 : 28)
      const bx = w * (mini ? 0.55 : 0.8) + px * 0.5
      const grad = ctx.createLinearGradient(bx, 0, bx + sway, h)
      grad.addColorStop(0, 'rgba(244, 241, 232, 0.28)')
      grad.addColorStop(0.55, 'rgba(207, 242, 107, 0.12)')
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(bx - 6, 0)
      ctx.lineTo(bx + 6, 0)
      ctx.lineTo(bx + (mini ? 28 : 66) + sway, h)
      ctx.lineTo(bx - (mini ? 28 : 66) + sway, h)
      ctx.closePath()
      ctx.fill()
      for (const p of pts.slice(0, mini ? 5 : 14)) {
        p.y += p.vy * 0.28
        if (p.y < -4) {
          p.y = h + 4
          p.x = leftEdge + Math.random() * (w - leftEdge)
        }
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r * 0.85, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(244, 241, 232, 0.65)'
        ctx.fill()
      }
      break
    }

    case 'sunset-arena': {
      const g = ctx.createLinearGradient(0, h, 0, 0)
      g.addColorStop(0, 'rgba(255, 122, 47, 0.28)')
      g.addColorStop(0.55, 'rgba(251, 113, 133, 0.14)')
      g.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      for (let l = 0; l < 2; l++) {
        ctx.beginPath()
        for (let x = leftEdge * 0.6; x <= w; x += 10) {
          const y = h * (0.52 + l * 0.18) + Math.sin(x * 0.02 + t * 0.0018 + l * 2) * (mini ? 6 : 12)
          if (x === leftEdge * 0.6) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = l ? 'rgba(250, 204, 21, 0.78)' : 'rgba(255, 122, 47, 0.8)'
        ctx.lineWidth = mini ? 1.6 : 2.4
        ctx.stroke()
      }
      break
    }
  }
}
