/**
 * Studio-grade 60fps procedural Canvas VFX engine for the Profile Banner and
 * live mini-canvas swatches in the Pro Locker gallery (M18–M23).
 *
 * - Full-bleed atmospheric underlays + additive light blending ('lighter')
 * - 4-point specular foil glints, volumetric light beams, forked lightning cores,
 *   tapered comet trails, and holographic prism refraction across all 23 skins
 * - Theme-matched interactive tap shockwave + radial spark burst explosions
 * - Automatically pauses when tab is hidden or off-screen
 * - Renders a crisp static frame under prefers-reduced-motion (and in jsdom tests)
 */
import { useEffect, useRef } from 'react'
import type { ParticleFxId } from '../domain/particleFx'

export interface FxBurst {
  x: number
  y: number
  seq: number
}

export const FX_BURST_PALETTE: Record<ParticleFxId, { primary: string; secondary: string }> = {
  'phoenix-overdrive': { primary: '#fb923c', secondary: '#fef08a' },
  'golden-pickle': { primary: '#facc15', secondary: '#cff26b' },
  'duo-resonance': { primary: '#38bdf8', secondary: '#cff26b' },
  'obsidian-crown': { primary: '#facc15', secondary: '#c084fc' },
  'neon-court': { primary: '#cff26b', secondary: '#38bdf8' },
  'champions-arrival': { primary: '#facc15', secondary: '#fef08a' },
  'rally-velocity': { primary: '#cff26b', secondary: '#4ade80' },
  'emerald-prestige': { primary: '#facc15', secondary: '#34d399' },
  'bounce-theory': { primary: '#cff26b', secondary: '#a3e635' },
  'carbon-elite': { primary: '#e2e8f0', secondary: '#38bdf8' },
  'holo-signature': { primary: '#c084fc', secondary: '#38bdf8' },
  'impact-frame': { primary: '#ff7a2f', secondary: '#cff26b' },
  'rank-override': { primary: '#facc15', secondary: '#cff26b' },
  'stadium-spotlight': { primary: '#f4f1e8', secondary: '#cff26b' },
  'sunset-arena': { primary: '#ff7a2f', secondary: '#fb7185' },
  'solar-embers': { primary: '#facc15', secondary: '#ff7a2f' },
  'plasma-arcs': { primary: '#c084fc', secondary: '#38bdf8' },
  'frost-shards': { primary: '#7dd3fc', secondary: '#e0f2fe' },
  'verdant-spores': { primary: '#4ade80', secondary: '#cff26b' },
  'prism-nova': { primary: '#facc15', secondary: '#cff26b' },
  'tidal-mist': { primary: '#38bdf8', secondary: '#a855f7' },
  'court-sparks': { primary: '#cff26b', secondary: '#86efac' },
  'fan-favorite': { primary: '#fb7185', secondary: '#2dd4bf' },
  'rivalry-clash': { primary: '#fb7185', secondary: '#38bdf8' },
  'hot-streak': { primary: '#fb923c', secondary: '#f43f5e' },
  'crown-fall': { primary: '#facc15', secondary: '#cff26b' },
  'void-aurora': { primary: '#34d399', secondary: '#c084fc' },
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
  layer: number
}

interface BurstSpark {
  dx: number
  dy: number
  dist: number
  size: number
  alt: boolean
}

interface Ripple {
  x: number
  y: number
  p: number
  primary: string
  secondary: string
  sparks: BurstSpark[]
}

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function makeSparks(count: number): BurstSpark[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45
    return {
      dx: Math.cos(angle),
      dy: Math.sin(angle),
      dist: 24 + Math.random() * 38,
      size: 1.8 + Math.random() * 2.2,
      alt: i % 2 === 1,
    }
  })
}

export function ParticleOverlay({ id, mini = false, burst = null, pointer = null, className = '' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ripplesRef = useRef<Ripple[]>([])
  const pointerRef = useRef(pointer)
  pointerRef.current = pointer

  useEffect(() => {
    if (!burst) return
    const pal = FX_BURST_PALETTE[id]
    ripplesRef.current.push({
      x: burst.x,
      y: burst.y,
      p: 0,
      primary: pal.primary,
      secondary: pal.secondary,
      sparks: makeSparks(10),
    })
    if (ripplesRef.current.length > 8) ripplesRef.current.shift()
  }, [burst, id])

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

    const count = mini ? 14 : 34
    const pts: Pt[] = Array.from({ length: count }, (_, i) => ({
      x: (mini ? 0.04 : 0.14) * w + Math.random() * (mini ? 0.92 : 0.86) * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.9,
      vy: -0.45 - Math.random() * 1.1,
      r: (mini ? 1.1 : 1.5) + Math.random() * (mini ? 1.8 : 2.6),
      ph: Math.random() * Math.PI * 2,
      i,
      layer: i % 3,
    }))
    const ball = {
      x: w * (mini ? 0.56 : 0.74),
      y: h * 0.36,
      vx: mini ? 1.25 : 2.05,
      vy: mini ? 0.95 : 1.55,
      trail: [] as { x: number; y: number }[],
    }
    const bounceRipples: Ripple[] = []

    const draw = (t: number) => {
      ctx!.clearRect(0, 0, w, h)
      const px = pointerRef.current ? (pointerRef.current.x - 0.5) * (mini ? 0 : 18) : 0
      const py = pointerRef.current ? (pointerRef.current.y - 0.5) * (mini ? 0 : 10) : 0
      drawFx(ctx!, id, w, h, t, pts, ball, bounceRipples, mini, px, py)

      // Themed interactive tap shockwaves + radial spark burst
      if (ripplesRef.current.length > 0) {
        ctx!.save()
        ctx!.globalCompositeOperation = 'lighter'
        for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
          const rp = ripplesRef.current[i]!
          rp.p += 0.032
          if (rp.p >= 1) {
            ripplesRef.current.splice(i, 1)
            continue
          }
          const ease = 1 - Math.pow(1 - rp.p, 3)
          const alpha = 1 - rp.p
          // Impact flash core
          if (rp.p < 0.35) {
            const flash = (1 - rp.p / 0.35) * 0.55
            fillGlow(ctx!, rp.x, rp.y, 18 + ease * 26, hexToRgba('#ffffff', flash), hexToRgba(rp.primary, 0))
          }
          // Outer & inner concentric rings
          ctx!.beginPath()
          ctx!.arc(rp.x, rp.y, 5 + ease * 58, 0, Math.PI * 2)
          ctx!.strokeStyle = hexToRgba(rp.primary, alpha * 0.9)
          ctx!.lineWidth = 2.4 * alpha + 0.6
          ctx!.stroke()

          ctx!.beginPath()
          ctx!.arc(rp.x, rp.y, 3 + ease * 36, 0, Math.PI * 2)
          ctx!.strokeStyle = hexToRgba(rp.secondary, alpha * 0.72)
          ctx!.lineWidth = 1.4
          ctx!.stroke()

          // Radial sparks
          for (const sp of rp.sparks) {
            const sx = rp.x + sp.dx * sp.dist * ease
            const sy = rp.y + sp.dy * sp.dist * ease
            drawSparkStar(ctx!, sx, sy, sp.size * (0.4 + alpha * 0.9), sp.alt ? rp.secondary : rp.primary, rp.p * 2)
          }
        }
        ctx!.restore()
      }
    }

    // Draw one crisp frame immediately (covers reduced-motion + SSR/tests)
    draw(1800)
    if (reducedMotion()) return

    let raf = 0
    let inView = true
    let hidden = document.visibilityState === 'hidden'
    let lastFrame = 0

    const loop = (t: number) => {
      if (!hidden && inView && (!mini || t - lastFrame >= 32)) {
        lastFrame = t
        draw(t)
      }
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

/** High-contrast miniature live-canvas swatch for Pro Locker gallery cards. */
export function ParticlePreviewIcon({ id }: { id: ParticleFxId }) {
  return (
    <div className="relative h-16 w-full overflow-hidden rounded-xl border border-line/60 bg-stage-deep">
      <ParticleOverlay id={id} mini />
    </div>
  )
}

// --- Studio VFX Primitives ---------------------------------------------------

function fillGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, inner: string, outer = 'rgba(0,0,0,0)') {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r))
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, Math.max(1, r), 0, Math.PI * 2)
  ctx.fill()
}

function drawSparkStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot = 0) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i
    const rad = i % 2 === 0 ? r : r * 0.24
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad)
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad)
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.fill()
  ctx.restore()
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  c0: string,
  c1: string,
  c2 = 'rgba(0,0,0,0)',
) {
  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, c2)
  g.addColorStop(0.42, c1)
  g.addColorStop(1, c0)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

function drawBolt(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  t: number,
  seed: number,
  segs: number,
  amp: number,
  glowColor: string,
  coreColor: string,
  width: number,
) {
  const coords: [number, number][] = [[x0, y0]]
  for (let s = 1; s < segs; s++) {
    const f = s / segs
    const jitter = Math.sin(t * 0.015 + s * 2.7 + seed * 5.1) * amp + Math.cos(t * 0.023 + s * 4.1 + seed) * amp * 0.45
    coords.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + jitter])
  }
  coords.push([x1, y1])

  // Outer glow stroke
  ctx.beginPath()
  coords.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  ctx.strokeStyle = glowColor
  ctx.lineWidth = width * 3.1
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()

  // Bright core filament
  ctx.beginPath()
  coords.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
  ctx.strokeStyle = coreColor
  ctx.lineWidth = width
  ctx.stroke()
}

// --- All 23 Upgraded Studio VFX Renderers ------------------------------------

function drawFx(
  ctx: CanvasRenderingContext2D,
  id: ParticleFxId,
  w: number,
  h: number,
  t: number,
  pts: Pt[],
  ball: { x: number; y: number; vx: number; vy: number; trail: { x: number; y: number }[] },
  bounceRipples: Ripple[],
  mini: boolean,
  px: number,
  py: number,
) {
  const focusX = mini ? 0.06 * w : 0.34 * w

  switch (id) {
    // =========================================================================
    // M25 EXCLUSIVE ACHIEVEMENT-UNLOCKED SIGNATURE VFX (4)
    // =========================================================================

    case 'phoenix-overdrive': {
      drawBackdrop(ctx, w, h, 'rgba(234, 88, 12, 0.34)', 'rgba(185, 28, 28, 0.22)', 'rgba(250, 204, 21, 0.05)')
      const cx = w * (mini ? 0.54 : 0.78) + px * 0.45
      const cy = h * 0.56 + py * 0.35
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const flap = Math.sin(t * 0.0036) * (mini ? 5 : 12)
      fillGlow(ctx, cx, cy, mini ? 34 : 78, 'rgba(251, 146, 60, 0.45)')
      fillGlow(ctx, cx, cy, mini ? 14 : 30, 'rgba(254, 240, 138, 0.65)')
      // Twin blazing phoenix wing arcs
      for (const dir of [-1, 1] as const) {
        for (let f = 0; f < 3; f++) {
          ctx.beginPath()
          ctx.moveTo(cx, cy + f * (mini ? 2.5 : 5))
          ctx.quadraticCurveTo(
            cx + dir * (mini ? 22 : 52),
            cy - (mini ? 16 : 36) - f * (mini ? 3 : 6) + flap,
            cx + dir * (mini ? 46 : 112),
            cy - (mini ? 10 : 22) + f * (mini ? 5 : 10) + flap * 1.4,
          )
          ctx.strokeStyle = f === 0 ? 'rgba(254, 240, 138, 0.92)' : f === 1 ? 'rgba(251, 146, 60, 0.85)' : 'rgba(244, 63, 94, 0.72)'
          ctx.lineWidth = (mini ? 2.2 : 3.4) - f * 0.5
          ctx.lineCap = 'round'
          ctx.stroke()
        }
      }
      // Rising incandescent plasma feathers
      for (const p of pts.slice(0, mini ? 10 : 24)) {
        p.y += p.vy * 1.15
        p.x += Math.sin(t * 0.003 + p.ph) * 0.65
        if (p.y < -8) {
          p.y = h + 6
          p.x = focusX + Math.random() * (w - focusX)
        }
        drawSparkStar(ctx, p.x, p.y, mini ? 2.8 : 4.8, p.i % 2 === 0 ? '#fef08a' : '#fb923c', t * 0.002 + p.ph)
      }
      ctx.restore()
      break
    }

    case 'golden-pickle': {
      drawBackdrop(ctx, w, h, 'rgba(250, 204, 21, 0.30)', 'rgba(132, 204, 22, 0.16)', 'rgba(250, 204, 21, 0.04)')
      const cx = w * (mini ? 0.54 : 0.78) + px * 0.4
      const cy = h * 0.5 + py * 0.35
      const rad = mini ? 13 : 28
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      // Expanding liquid-gold shockwaves
      for (let k = 0; k < 2; k++) {
        const prog = ((t * 0.00075) + k * 0.5) % 1
        ctx.beginPath()
        ctx.arc(cx, cy, rad + prog * (mini ? 26 : 58), 0, Math.PI * 2)
        ctx.strokeStyle = k === 0 ? `rgba(250, 204, 21, ${(1 - prog) * 0.85})` : `rgba(207, 242, 107, ${(1 - prog) * 0.72})`
        ctx.lineWidth = 2.2
        ctx.stroke()
      }
      // Radiant 24k golden pickleball orb
      fillGlow(ctx, cx, cy, rad * 2.2, 'rgba(250, 204, 21, 0.42)')
      const ballGrad = ctx.createRadialGradient(cx - rad * 0.3, cy - rad * 0.3, 2, cx, cy, rad)
      ballGrad.addColorStop(0, '#fef9c3')
      ballGrad.addColorStop(0.55, '#facc15')
      ballGrad.addColorStop(1, '#b45309')
      ctx.fillStyle = ballGrad
      ctx.beginPath()
      ctx.arc(cx, cy, rad, 0, Math.PI * 2)
      ctx.fill()
      // Pickleball holes
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = 'rgba(120, 53, 15, 0.55)'
      const holes = [[-0.35, -0.25], [0.28, -0.32], [0.02, 0.05], [-0.28, 0.34], [0.34, 0.25]] as const
      for (const [hx, hy] of holes) {
        ctx.beginPath()
        ctx.arc(cx + hx * rad, cy + hy * rad, mini ? 1.8 : 3.4, 0, Math.PI * 2)
        ctx.fill()
      }
      // Orbiting 4-point gold & lime foil stars
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < (mini ? 4 : 8); i++) {
        const a = t * 0.0014 + (i * Math.PI * 2) / (mini ? 4 : 8)
        const sx = cx + Math.cos(a) * (rad * 1.55)
        const sy = cy + Math.sin(a) * (rad * 1.1)
        drawSparkStar(ctx, sx, sy, mini ? 3 : 5.2, i % 2 ? '#cff26b' : '#fef08a', a)
      }
      ctx.restore()
      break
    }

    case 'duo-resonance': {
      drawBackdrop(ctx, w, h, 'rgba(56, 189, 248, 0.24)', 'rgba(132, 204, 22, 0.16)', 'rgba(14, 165, 233, 0.04)')
      const cx = w * (mini ? 0.54 : 0.77) + px * 0.4
      const cy = h * 0.5 + py * 0.35
      const orbitX = mini ? 22 : 48
      const orbitY = mini ? 11 : 22
      const a = t * 0.0022
      const ax = cx + Math.cos(a) * orbitX
      const ay = cy + Math.sin(a) * orbitY
      const bx = cx + Math.cos(a + Math.PI) * orbitX
      const by = cy + Math.sin(a + Math.PI) * orbitY
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      // Harmonic orbit ellipse
      ctx.beginPath()
      ctx.ellipse(cx, cy, orbitX, orbitY, 0, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(207, 242, 107, 0.26)'
      ctx.lineWidth = 1.4
      ctx.stroke()
      // Crackling energy tether between the two partners
      drawBolt(ctx, ax, ay, bx, by, t, 7, 6, mini ? 4 : 9, 'rgba(56, 189, 248, 0.42)', 'rgba(236, 252, 203, 0.92)', mini ? 1.2 : 1.8)
      // Partner A (cyan) and Partner B (volt-lime) spheres
      fillGlow(ctx, ax, ay, mini ? 14 : 28, 'rgba(56, 189, 248, 0.65)')
      fillGlow(ctx, bx, by, mini ? 14 : 28, 'rgba(207, 242, 107, 0.65)')
      drawSparkStar(ctx, ax, ay, mini ? 4.2 : 7.5, '#7dd3fc', a)
      drawSparkStar(ctx, bx, by, mini ? 4.2 : 7.5, '#cff26b', -a)
      ctx.restore()
      break
    }

    case 'obsidian-crown': {
      drawBackdrop(ctx, w, h, 'rgba(88, 28, 135, 0.34)', 'rgba(250, 204, 21, 0.16)', 'rgba(15, 23, 42, 0.22)')
      const cx = w * (mini ? 0.54 : 0.78) + px * 0.45
      const cy = h * 0.52 + py * 0.35
      const sz = mini ? 15 : 32
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      // Sweeping diamond vault beam
      const beamX = ((t * 0.06) % (w + 160)) - 80
      const bg = ctx.createLinearGradient(beamX - 28, 0, beamX + 28, 0)
      bg.addColorStop(0, 'rgba(0,0,0,0)')
      bg.addColorStop(0.5, 'rgba(250, 204, 21, 0.22)')
      bg.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = bg
      ctx.fillRect(beamX - 28, 0, 56, h)
      // Regal halo + geometric gold crown filigree
      fillGlow(ctx, cx, cy, sz * 2.1, 'rgba(192, 132, 252, 0.32)')
      fillGlow(ctx, cx, cy - sz * 0.2, sz * 1.2, 'rgba(250, 204, 21, 0.36)')
      ctx.beginPath()
      ctx.moveTo(cx - sz * 0.9, cy + sz * 0.45)
      ctx.lineTo(cx - sz * 0.72, cy - sz * 0.42)
      ctx.lineTo(cx - sz * 0.28, cy + sz * 0.04)
      ctx.lineTo(cx, cy - sz * 0.68)
      ctx.lineTo(cx + sz * 0.28, cy + sz * 0.04)
      ctx.lineTo(cx + sz * 0.72, cy - sz * 0.42)
      ctx.lineTo(cx + sz * 0.9, cy + sz * 0.45)
      ctx.closePath()
      ctx.fillStyle = 'rgba(250, 204, 21, 0.22)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.95)'
      ctx.lineWidth = mini ? 1.5 : 2.2
      ctx.lineJoin = 'round'
      ctx.stroke()
      // Crown jewel starlight
      drawSparkStar(ctx, cx, cy - sz * 0.68, mini ? 3.5 : 6.2, '#fef08a', t * 0.002)
      for (const p of pts.slice(0, mini ? 6 : 16)) {
        const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 0.003 + p.ph))
        drawSparkStar(ctx, p.x, p.y, (mini ? 2 : 3.8) * tw, p.i % 2 ? '#e9d5ff' : '#fde047', p.ph)
      }
      ctx.restore()
      break
    }

    // =========================================================================
    // MYTHIC SHOWSTOPPERS (6)
    // =========================================================================

    case 'champions-arrival': {
      drawBackdrop(ctx, w, h, 'rgba(250, 204, 21, 0.24)', 'rgba(180, 83, 9, 0.14)', 'rgba(250, 204, 21, 0.04)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const sway = Math.sin(t * 0.0014) * (mini ? 12 : 28)
      // Triple volumetric stadium god-rays
      const beams = mini ? [0.35, 0.72] : [0.58, 0.78, 0.94]
      beams.forEach((bxFrac, k) => {
        const bx = w * bxFrac + px * (0.4 + k * 0.18)
        const spread = mini ? 26 : 62
        const dir = k % 2 === 0 ? 1 : -1
        const grad = ctx.createLinearGradient(bx, 0, bx + sway * dir, h)
        grad.addColorStop(0, k === 1 ? 'rgba(254, 249, 195, 0.48)' : 'rgba(250, 204, 21, 0.34)')
        grad.addColorStop(0.55, 'rgba(250, 204, 21, 0.12)')
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.moveTo(bx - 5, 0)
        ctx.lineTo(bx + 5, 0)
        ctx.lineTo(bx + spread + sway * dir, h)
        ctx.lineTo(bx - spread + sway * dir, h)
        ctx.closePath()
        ctx.fill()
      })
      // Crown lens bloom at top right
      fillGlow(ctx, w * (mini ? 0.56 : 0.78) + px * 0.5, h * 0.12 + py * 0.3, mini ? 36 : 78, 'rgba(254, 240, 138, 0.36)')
      // Rising metallic gold sparks + 4-point lens glints
      for (const p of pts.slice(0, mini ? 10 : 24)) {
        p.y += p.vy * (0.5 + p.layer * 0.25)
        p.x += Math.sin(t * 0.002 + p.ph) * 0.35
        if (p.y < -8) {
          p.y = h + 6
          p.x = focusX + Math.random() * (w - focusX)
        }
        const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 0.003 + p.ph))
        if (p.i % 4 === 0) {
          drawSparkStar(ctx, p.x, p.y, (mini ? 3.2 : 5.6) * tw, `rgba(254, 240, 138, ${tw})`, t * 0.001 + p.ph)
        } else {
          fillGlow(ctx, p.x, p.y, p.r * 2.2, `rgba(250, 204, 21, ${tw * 0.45})`)
          ctx.fillStyle = `rgba(254, 249, 195, ${tw})`
          ctx.fillRect(p.x - 1.2, p.y - 1.2, mini ? 2.2 : 2.8, mini ? 2.2 : 2.8)
        }
      }
      ctx.restore()
      break
    }

    case 'emerald-prestige': {
      drawBackdrop(ctx, w, h, 'rgba(16, 185, 129, 0.24)', 'rgba(6, 78, 59, 0.22)', 'rgba(16, 185, 129, 0.04)')
      const r = mini ? 11 : 17
      const dx = r * 1.5
      const dy = r * Math.sqrt(3)
      const sheenX = ((t * 0.075) % (w + 200)) - 100
      const sheen2 = (((t * 0.075) + w * 0.55) % (w + 200)) - 100
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let x = focusX * 0.5; x < w + r; x += dx) {
        for (let y = -r; y < h + r; y += dy) {
          const ox = Math.round(x / dx) % 2 ? dy / 2 : 0
          const cy = y + ox + py * 0.25
          const cx = x + px * 0.25
          const hi = Math.max(
            Math.max(0, 1 - Math.abs(cx - sheenX) / (mini ? 42 : 76)),
            Math.max(0, 1 - Math.abs(cx - sheen2) / (mini ? 30 : 54)) * 0.7,
          )
          ctx.beginPath()
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i
            const hx = cx + Math.cos(a) * (r - 1.6)
            const hy = cy + Math.sin(a) * (r - 1.6)
            if (i === 0) ctx.moveTo(hx, hy)
            else ctx.lineTo(hx, hy)
          }
          ctx.closePath()
          if (hi > 0.45) {
            ctx.fillStyle = `rgba(250, 204, 21, ${(hi - 0.4) * 0.16})`
            ctx.fill()
          }
          ctx.strokeStyle =
            hi > 0.3
              ? `rgba(250, 204, 21, ${0.22 + hi * 0.65})`
              : `rgba(52, 211, 153, ${0.14 + hi * 0.28})`
          ctx.lineWidth = hi > 0.5 ? 1.6 : 1
          ctx.stroke()
          if (hi > 0.78 && !mini) {
            drawSparkStar(ctx, cx, cy, 4.4 * hi, `rgba(254, 240, 138, ${hi * 0.9})`, t * 0.0015)
          }
        }
      }
      fillGlow(ctx, w * 0.85 + px * 0.5, h * 0.5 + py * 0.4, mini ? 42 : 95, 'rgba(52, 211, 153, 0.24)')
      ctx.restore()
      break
    }

    case 'holo-signature': {
      drawBackdrop(ctx, w, h, 'rgba(192, 132, 252, 0.22)', 'rgba(56, 189, 248, 0.14)', 'rgba(207, 242, 107, 0.05)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const shift = (((t * 0.068) + px * 2.2) % (w + 240)) - 120
      const bands = [
        'rgba(207, 242, 107, 0.28)',
        'rgba(56, 189, 248, 0.30)',
        'rgba(192, 132, 252, 0.32)',
        'rgba(244, 114, 182, 0.26)',
        'rgba(250, 204, 21, 0.30)',
      ]
      bands.forEach((col, i) => {
        const x = shift + i * (mini ? 16 : 30)
        const g = ctx.createLinearGradient(x - 16, 0, x + 16, 0)
        g.addColorStop(0, 'rgba(0,0,0,0)')
        g.addColorStop(0.5, col)
        g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.strokeStyle = g
        ctx.lineWidth = mini ? 14 : 26
        ctx.beginPath()
        ctx.moveTo(x, -10)
        ctx.lineTo(x - h * 0.65, h + 10)
        ctx.stroke()
      })
      // Micro-foil holographic diamond sparkles
      for (const p of pts.slice(0, mini ? 10 : 22)) {
        const dist = Math.abs(p.x - (shift + 40))
        const glint = Math.max(0.18, 1 - dist / (mini ? 45 : 95)) * (0.5 + 0.5 * Math.sin(t * 0.004 + p.ph))
        const cols = ['#cff26b', '#7dd3fc', '#e879f9', '#fef08a']
        drawSparkStar(ctx, p.x, p.y, (mini ? 2.6 : 4.8) * (0.5 + glint), hexToRgba(cols[p.i % cols.length]!, glint), p.ph)
      }
      ctx.restore()
      break
    }

    case 'prism-nova': {
      drawBackdrop(ctx, w, h, 'rgba(250, 204, 21, 0.22)', 'rgba(132, 204, 22, 0.14)', 'rgba(250, 204, 21, 0.03)')
      const cx = w * (mini ? 0.52 : 0.78) + px * 0.5
      const cy = h * 0.5 + py * 0.4
      const rad = mini ? 22 : 52
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      // Glowing nova core
      const pulse = 0.85 + 0.15 * Math.sin(t * 0.004)
      fillGlow(ctx, cx, cy, rad * 1.45 * pulse, 'rgba(250, 204, 21, 0.36)')
      fillGlow(ctx, cx, cy, rad * 0.55 * pulse, 'rgba(255, 255, 255, 0.55)')
      // Orbiting astrolabe rings
      ctx.strokeStyle = 'rgba(207, 242, 107, 0.35)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(cx, cy, rad * 1.06, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([4, 6])
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.5)'
      ctx.beginPath()
      ctx.arc(cx, cy, rad * 0.74, t * 0.001, t * 0.001 + Math.PI * 1.7)
      ctx.stroke()
      ctx.setLineDash([])
      // Counter-rotating sacred-geometry prism stars
      ctx.translate(cx, cy)
      for (let k = 0; k < 2; k++) {
        ctx.save()
        ctx.rotate((k ? -1 : 1) * t * 0.00085)
        ctx.beginPath()
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8
          const r = i % 2 === 0 ? rad : rad * 0.38
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        ctx.closePath()
        ctx.fillStyle = k ? 'rgba(207, 242, 107, 0.1)' : 'rgba(250, 204, 21, 0.14)'
        ctx.fill()
        ctx.strokeStyle = k ? 'rgba(207, 242, 107, 0.82)' : 'rgba(254, 240, 138, 0.92)'
        ctx.lineWidth = mini ? 1.4 : 2
        ctx.stroke()
        ctx.restore()
      }
      ctx.restore()
      // Orbiting star glints
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < (mini ? 4 : 8); i++) {
        const a = t * 0.0012 + (i * Math.PI * 2) / (mini ? 4 : 8)
        const ox = cx + Math.cos(a) * rad * (1.05 + (i % 2) * 0.22)
        const oy = cy + Math.sin(a) * rad * (0.68 + (i % 2) * 0.2)
        drawSparkStar(ctx, ox, oy, mini ? 2.6 : 4.2, i % 2 ? '#cff26b' : '#fef08a', a)
      }
      ctx.restore()
      break
    }

    case 'void-aurora': {
      drawBackdrop(ctx, w, h, 'rgba(88, 28, 135, 0.38)', 'rgba(15, 23, 42, 0.32)', 'rgba(49, 46, 129, 0.14)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      // 4 flowing additive aurora curtains
      const ribbons = [
        { y: 0.34, amp: 16, col0: 'rgba(52, 211, 153, 0.34)', col1: 'rgba(52, 211, 153, 0)' },
        { y: 0.46, amp: 20, col0: 'rgba(168, 85, 247, 0.34)', col1: 'rgba(168, 85, 247, 0)' },
        { y: 0.58, amp: 14, col0: 'rgba(56, 189, 248, 0.28)', col1: 'rgba(56, 189, 248, 0)' },
        { y: 0.26, amp: 12, col0: 'rgba(232, 121, 249, 0.22)', col1: 'rgba(232, 121, 249, 0)' },
      ]
      ribbons.forEach((rb, l) => {
        const grad = ctx.createLinearGradient(0, h * (rb.y - 0.2), 0, h)
        grad.addColorStop(0, rb.col0)
        grad.addColorStop(0.75, rb.col1)
        ctx.beginPath()
        ctx.moveTo(0, h)
        for (let x = 0; x <= w; x += 10) {
          const wy =
            h * rb.y +
            py * (0.2 + l * 0.1) +
            Math.sin(x * 0.016 + t * (0.0014 + l * 0.00025) + l * 1.7) * (mini ? rb.amp * 0.45 : rb.amp)
          ctx.lineTo(x, wy)
        }
        ctx.lineTo(w, h)
        ctx.closePath()
        ctx.fillStyle = grad
        ctx.fill()
      })
      // Cosmic twinkling starfield + shooting star
      for (const p of pts.slice(0, mini ? 10 : 24)) {
        const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 0.0032 + p.ph))
        if (p.i % 5 === 0) {
          drawSparkStar(ctx, p.x, p.y, (mini ? 2.5 : 4.2) * tw, `rgba(233, 213, 255, ${tw})`, p.ph)
        } else {
          ctx.fillStyle = p.i % 2 ? `rgba(167, 243, 208, ${tw})` : `rgba(233, 213, 255, ${tw})`
          ctx.fillRect(p.x, p.y, 2, 2)
        }
      }
      if (!mini) {
        const sp = (t * 0.00045) % 1
        if (sp < 0.28) {
          const f = sp / 0.28
          const sx = w * (0.45 + f * 0.5)
          const sy = h * (0.12 + f * 0.42)
          const g = ctx.createLinearGradient(sx, sy, sx - 44, sy - 22)
          g.addColorStop(0, 'rgba(255,255,255,0.95)')
          g.addColorStop(1, 'rgba(168,85,247,0)')
          ctx.strokeStyle = g
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(sx, sy)
          ctx.lineTo(sx - 44, sy - 22)
          ctx.stroke()
        }
      }
      ctx.restore()
      break
    }

    case 'rank-override': {
      drawBackdrop(ctx, w, h, 'rgba(250, 204, 21, 0.22)', 'rgba(132, 204, 22, 0.14)', 'rgba(250, 204, 21, 0.03)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      // Subtle cyber scanlines
      ctx.fillStyle = 'rgba(207, 242, 107, 0.05)'
      for (let y = 0; y < h; y += mini ? 5 : 7) {
        ctx.fillRect(focusX * 0.5, y, w, 1)
      }
      const cols = mini ? 4 : 6
      for (let c = 0; c < cols; c++) {
        const cx = focusX + ((c + 0.5) / cols) * (w - focusX) + px * 0.2
        for (let k = 0; k < 2; k++) {
          const cy = h + 16 - (((t * 0.055) + c * 28 + k * (h * 0.55)) % (h + 36))
          const sz = mini ? 5.5 : 10
          const alpha = Math.max(0.15, Math.min(1, (h - cy) / (h * 0.4)))
          // Outer bloom chevron
          ctx.beginPath()
          ctx.moveTo(cx - sz, cy + sz * 0.55)
          ctx.lineTo(cx, cy - sz * 0.5)
          ctx.lineTo(cx + sz, cy + sz * 0.55)
          ctx.strokeStyle = c % 2 === 0 ? `rgba(250, 204, 21, ${alpha * 0.38})` : `rgba(207, 242, 107, ${alpha * 0.34})`
          ctx.lineWidth = mini ? 4 : 6
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          ctx.stroke()
          // Crisp core chevron
          ctx.strokeStyle = c % 2 === 0 ? `rgba(254, 240, 138, ${alpha})` : `rgba(207, 242, 107, ${alpha})`
          ctx.lineWidth = mini ? 1.5 : 2.2
          ctx.stroke()
        }
      }
      ctx.restore()
      break
    }

    // =========================================================================
    // EPIC POWERHOUSES (6)
    // =========================================================================

    case 'neon-court': {
      drawBackdrop(ctx, w, h, 'rgba(132, 204, 22, 0.24)', 'rgba(14, 165, 233, 0.14)', 'rgba(207, 242, 107, 0.03)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const vx = w * (mini ? 0.58 : 0.78) + px * 0.6
      const vy = h * 0.08
      fillGlow(ctx, vx, vy + 10, mini ? 42 : 95, 'rgba(207, 242, 107, 0.32)')
      // Perspective synthwave court sidelines with bloom
      for (let i = -3; i <= 3; i++) {
        const x1 = vx + i * (mini ? 10 : 22)
        const x2 = w * (mini ? 0.46 : 0.56) + i * (mini ? 32 : 68)
        ctx.beginPath()
        ctx.moveTo(x1, vy)
        ctx.lineTo(x2, h + 10)
        ctx.strokeStyle = 'rgba(207, 242, 107, 0.16)'
        ctx.lineWidth = mini ? 3.5 : 5
        ctx.stroke()
        ctx.strokeStyle = i === 0 ? 'rgba(56, 189, 248, 0.7)' : 'rgba(207, 242, 107, 0.58)'
        ctx.lineWidth = mini ? 1 : 1.4
        ctx.stroke()
      }
      // Horizontal perspective depth lines + animated kitchen pulse
      const kp = 0.12 + 0.1 * Math.sin(t * 0.0032)
      ctx.fillStyle = `rgba(207, 242, 107, ${kp})`
      ctx.fillRect(focusX, h * 0.42, w - focusX, h * 0.26)
      for (let k = 0; k < 4; k++) {
        const frac = ((t * 0.00035 + k * 0.25) % 1)
        const sy = vy + Math.pow(frac, 1.6) * (h - vy)
        ctx.beginPath()
        ctx.moveTo(focusX * 0.7, sy)
        ctx.lineTo(w, sy)
        ctx.strokeStyle = `rgba(207, 242, 107, ${0.18 + frac * 0.65})`
        ctx.lineWidth = 1 + frac * 1.2
        ctx.stroke()
      }
      ctx.restore()
      break
    }

    case 'bounce-theory': {
      drawBackdrop(ctx, w, h, 'rgba(132, 204, 22, 0.2)', 'rgba(22, 101, 52, 0.14)', 'rgba(0,0,0,0)')
      const minX = focusX + 8
      const maxX = w - 12
      const minY = 12
      const maxY = h - 12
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
      ball.trail.push({ x: ball.x, y: ball.y })
      if (ball.trail.length > (mini ? 8 : 16)) ball.trail.shift()
      if (hit) {
        bounceRipples.push({
          x: ball.x,
          y: ball.y,
          p: 0,
          primary: '#cff26b',
          secondary: '#4ade80',
          sparks: makeSparks(5),
        })
      }
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      // Glowing comet trail
      for (let i = 1; i < ball.trail.length; i++) {
        const f = i / ball.trail.length
        ctx.beginPath()
        ctx.moveTo(ball.trail[i - 1]!.x, ball.trail[i - 1]!.y)
        ctx.lineTo(ball.trail[i]!.x, ball.trail[i]!.y)
        ctx.strokeStyle = `rgba(207, 242, 107, ${f * 0.65})`
        ctx.lineWidth = (mini ? 3 : 6) * f
        ctx.lineCap = 'round'
        ctx.stroke()
      }
      // Expanding double shockwaves + impact sparks
      for (let i = bounceRipples.length - 1; i >= 0; i--) {
        const rp = bounceRipples[i]!
        rp.p += 0.028
        if (rp.p >= 1) {
          bounceRipples.splice(i, 1)
          continue
        }
        const a = 1 - rp.p
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, (mini ? 3 : 6) + rp.p * (mini ? 22 : 48), 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(207, 242, 107, ${a * 0.9})`
        ctx.lineWidth = mini ? 1.5 : 2.2
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, (mini ? 2 : 4) + rp.p * (mini ? 12 : 28), 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(74, 222, 128, ${a * 0.6})`
        ctx.lineWidth = 1.2
        ctx.stroke()
      }
      // Glowing pickleball orb with hot core
      const bx = ball.x + px * 0.3
      const by = ball.y + py * 0.3
      fillGlow(ctx, bx, by, mini ? 12 : 22, 'rgba(207, 242, 107, 0.55)')
      ctx.beginPath()
      ctx.arc(bx, by, mini ? 4.2 : 6.8, 0, Math.PI * 2)
      ctx.fillStyle = '#cff26b'
      ctx.fill()
      ctx.beginPath()
      ctx.arc(bx - 1.5, by - 1.5, mini ? 1.5 : 2.5, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.fill()
      ctx.restore()
      break
    }

    case 'plasma-arcs': {
      drawBackdrop(ctx, w, h, 'rgba(168, 85, 247, 0.30)', 'rgba(56, 189, 248, 0.16)', 'rgba(88, 28, 135, 0.08)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      fillGlow(ctx, w * 0.8 + px * 0.4, h * 0.5 + py * 0.4, mini ? 42 : 95, 'rgba(168, 85, 247, 0.34)')
      const bolts = mini ? 2 : 4
      for (let b = 0; b < bolts; b++) {
        const x0 = focusX + b * (mini ? 6 : 12)
        const y0 = h * (0.85 - b * 0.2)
        const y1 = h * (0.2 + ((b + 1) % 3) * 0.26)
        drawBolt(
          ctx,
          x0,
          y0,
          w,
          y1,
          t,
          b + 1,
          7,
          mini ? 7 : 15,
          b % 2 === 0 ? 'rgba(192, 132, 252, 0.42)' : 'rgba(56, 189, 248, 0.38)',
          b % 2 === 0 ? 'rgba(243, 232, 255, 0.96)' : 'rgba(224, 242, 254, 0.94)',
          mini ? 1.2 : 1.8,
        )
      }
      // Crackling plasma sparks
      for (const p of pts.slice(0, mini ? 6 : 14)) {
        const tw = Math.abs(Math.sin(t * 0.008 + p.ph))
        if (tw > 0.65) {
          drawSparkStar(ctx, p.x, p.y, (mini ? 2.5 : 4.2) * tw, p.i % 2 ? '#e879f9' : '#7dd3fc', p.ph)
        }
      }
      ctx.restore()
      break
    }

    case 'hot-streak': {
      drawBackdrop(ctx, w, h, 'rgba(239, 68, 68, 0.32)', 'rgba(255, 122, 47, 0.18)', 'rgba(239, 68, 68, 0.04)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      fillGlow(ctx, w * 0.78 + px * 0.4, h * 0.9, mini ? 50 : 120, 'rgba(255, 122, 47, 0.42)')
      // 3 roaring flame currents
      for (let l = 0; l < 3; l++) {
        ctx.beginPath()
        for (let x = focusX * 0.6; x <= w; x += 8) {
          const y = h * (0.78 - l * 0.18) + Math.sin(x * 0.028 - t * (0.004 + l * 0.0008) + l * 2.1) * (mini ? 7 : 15)
          if (x === focusX * 0.6) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = ['rgba(244, 63, 94, 0.35)', 'rgba(251, 146, 60, 0.38)', 'rgba(250, 204, 21, 0.32)'][l]!
        ctx.lineWidth = mini ? 5 : 9
        ctx.stroke()
        ctx.strokeStyle = ['rgba(251, 113, 133, 0.92)', 'rgba(253, 186, 116, 0.95)', 'rgba(254, 240, 138, 0.9)'][l]!
        ctx.lineWidth = mini ? 1.5 : 2.3
        ctx.stroke()
      }
      // Rising blazing cinders
      for (const p of pts.slice(0, mini ? 8 : 20)) {
        p.y += p.vy * 1.25
        p.x += Math.sin(t * 0.004 + p.ph) * 0.7
        if (p.y < -8) {
          p.y = h + 6
          p.x = focusX + Math.random() * (w - focusX)
        }
        fillGlow(ctx, p.x, p.y, p.r * 2.4, 'rgba(251, 146, 60, 0.5)')
        ctx.fillStyle = '#fef08a'
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r * 0.65, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
      break
    }

    case 'crown-fall': {
      drawBackdrop(ctx, w, h, 'rgba(250, 204, 21, 0.22)', 'rgba(132, 204, 22, 0.12)', 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      fillGlow(ctx, w * 0.76, h * 0.15, mini ? 40 : 90, 'rgba(250, 204, 21, 0.26)')
      for (const p of pts.slice(0, mini ? 9 : 22)) {
        p.y += 0.55 + p.layer * 0.25
        p.x += Math.sin(t * 0.002 + p.ph) * 0.45
        if (p.y > h + 8) {
          p.y = -8
          p.x = focusX + Math.random() * (w - focusX)
        }
        const flip = Math.cos(t * 0.004 + p.ph)
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(t * 0.002 + p.ph)
        ctx.scale(1, Math.max(0.25, Math.abs(flip)))
        ctx.fillStyle = p.i % 3 === 0 ? 'rgba(207, 242, 107, 0.92)' : p.i % 3 === 1 ? 'rgba(250, 204, 21, 0.94)' : 'rgba(254, 249, 195, 0.92)'
        ctx.fillRect(-3.6, -2, 7.2, 4)
        ctx.restore()
        if (p.i % 5 === 0) {
          drawSparkStar(ctx, p.x, p.y, mini ? 2.5 : 4, 'rgba(254, 240, 138, 0.85)', p.ph)
        }
      }
      ctx.restore()
      break
    }

    case 'impact-frame': {
      drawBackdrop(ctx, w, h, 'rgba(255, 122, 47, 0.26)', 'rgba(207, 242, 107, 0.12)', 'rgba(0,0,0,0)')
      const cx = w * (mini ? 0.54 : 0.78) + px * 0.5
      const cy = h * 0.5 + py * 0.4
      const rays = mini ? 14 : 24
      const pulse = 0.65 + 0.35 * Math.sin(t * 0.007)
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      fillGlow(ctx, cx, cy, (mini ? 24 : 56) * pulse, 'rgba(255, 122, 47, 0.45)')
      fillGlow(ctx, cx, cy, (mini ? 10 : 22) * pulse, 'rgba(255, 255, 255, 0.6)')
      for (let i = 0; i < rays; i++) {
        const a = (Math.PI * 2 * i) / rays + t * 0.00035
        const inner = (mini ? 9 : 18) + (i % 3) * (mini ? 4 : 9)
        const outer = (mini ? 34 : 82) + (i % 4) * (mini ? 6 : 16)
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer)
        ctx.strokeStyle = i % 3 === 0 ? `rgba(255, 122, 47, ${0.88 * pulse})` : `rgba(207, 242, 107, ${0.82 * pulse})`
        ctx.lineWidth = (i % 2 === 0 ? 2.4 : 1.3) * (mini ? 0.7 : 1)
        ctx.lineCap = 'round'
        ctx.stroke()
      }
      ctx.restore()
      break
    }

    // =========================================================================
    // RARE & COMMON CLASSICS (11)
    // =========================================================================

    case 'rally-velocity': {
      drawBackdrop(ctx, w, h, 'rgba(132, 204, 22, 0.22)', 'rgba(34, 197, 94, 0.12)', 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const arcs = mini ? 2 : 4
      for (let a = 0; a < arcs; a++) {
        const p = ((t * 0.00095) + a * 0.26) % 1
        const x0 = focusX * 0.65
        const y0 = h * (0.9 - a * 0.15)
        const cx = w * (mini ? 0.56 : 0.7) + px * 0.4
        const cy = h * (0.06 + a * 0.16) + py * 0.4
        const x1 = w * 0.98
        const y1 = h * (0.68 - a * 0.16)
        const start = Math.max(0, p - 0.34)
        // Outer glow arc
        ctx.beginPath()
        for (let s = start; s <= p; s += 0.02) {
          const u = 1 - s
          const x = u * u * x0 + 2 * u * s * cx + s * s * x1
          const y = u * u * y0 + 2 * u * s * cy + s * s * y1
          if (s === start) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = 'rgba(207, 242, 107, 0.28)'
        ctx.lineWidth = mini ? 4.5 : 7.5
        ctx.lineCap = 'round'
        ctx.stroke()
        ctx.strokeStyle = a % 2 === 0 ? 'rgba(207, 242, 107, 0.92)' : 'rgba(134, 239, 172, 0.86)'
        ctx.lineWidth = mini ? 1.6 : 2.3
        ctx.stroke()

        const u = 1 - p
        const bx = u * u * x0 + 2 * u * p * cx + p * p * x1
        const by = u * u * y0 + 2 * u * p * cy + p * p * y1
        fillGlow(ctx, bx, by, mini ? 8 : 15, 'rgba(207, 242, 107, 0.65)')
        ctx.beginPath()
        ctx.arc(bx, by, mini ? 2.6 : 4.2, 0, Math.PI * 2)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
      }
      ctx.restore()
      break
    }

    case 'carbon-elite': {
      drawBackdrop(ctx, w, h, 'rgba(148, 163, 184, 0.18)', 'rgba(56, 189, 248, 0.08)', 'rgba(0,0,0,0)')
      const step = mini ? 9 : 13
      const sheenX = (((t * 0.068) + px * 1.5) % (w + 180)) - 90
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let x = focusX * 0.4; x < w + step; x += step) {
        const hi = Math.max(0, 1 - Math.abs(x - sheenX) / (mini ? 38 : 74))
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x - h * 0.45, h)
        ctx.strokeStyle = hi > 0.4 ? `rgba(186, 230, 253, ${0.14 + hi * 0.42})` : `rgba(244, 241, 232, ${0.07 + hi * 0.2})`
        ctx.lineWidth = mini ? 2 : 3.2
        ctx.stroke()
      }
      ctx.restore()
      break
    }

    case 'stadium-spotlight': {
      drawBackdrop(ctx, w, h, 'rgba(244, 241, 232, 0.16)', 'rgba(207, 242, 107, 0.10)', 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const sway = Math.sin(t * 0.0012) * (mini ? 12 : 28)
      const bx = w * (mini ? 0.54 : 0.78) + px * 0.5
      const grad = ctx.createLinearGradient(bx, 0, bx + sway, h)
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.36)')
      grad.addColorStop(0.55, 'rgba(207, 242, 107, 0.16)')
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(bx - 7, 0)
      ctx.lineTo(bx + 7, 0)
      ctx.lineTo(bx + (mini ? 32 : 76) + sway, h)
      ctx.lineTo(bx - (mini ? 32 : 76) + sway, h)
      ctx.closePath()
      ctx.fill()
      fillGlow(ctx, bx, 6, mini ? 24 : 52, 'rgba(255, 255, 255, 0.42)')
      for (const p of pts.slice(0, mini ? 8 : 18)) {
        p.y += p.vy * 0.25
        if (p.y < -4) {
          p.y = h + 4
          p.x = focusX + Math.random() * (w - focusX)
        }
        fillGlow(ctx, p.x, p.y, p.r * 2.2, 'rgba(244, 241, 232, 0.45)')
      }
      ctx.restore()
      break
    }

    case 'sunset-arena': {
      drawBackdrop(ctx, w, h, 'rgba(255, 122, 47, 0.32)', 'rgba(251, 113, 133, 0.18)', 'rgba(250, 204, 21, 0.04)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      fillGlow(ctx, w * (mini ? 0.55 : 0.8) + px * 0.4, h * 0.35 + py * 0.3, mini ? 36 : 78, 'rgba(250, 204, 21, 0.34)')
      for (let l = 0; l < 3; l++) {
        ctx.beginPath()
        for (let x = focusX * 0.4; x <= w; x += 10) {
          const y = h * (0.5 + l * 0.16) + Math.sin(x * 0.02 + t * 0.0018 + l * 2) * (mini ? 6 : 12)
          if (x === focusX * 0.4) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = ['rgba(255, 122, 47, 0.85)', 'rgba(250, 204, 21, 0.82)', 'rgba(251, 113, 133, 0.72)'][l]!
        ctx.lineWidth = mini ? 1.7 : 2.6
        ctx.stroke()
      }
      ctx.restore()
      break
    }

    case 'solar-embers': {
      drawBackdrop(ctx, w, h, 'rgba(250, 204, 21, 0.24)', 'rgba(255, 122, 47, 0.14)', 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      fillGlow(ctx, w * 0.84 + px * 0.4, h * 0.22 + py * 0.3, mini ? 42 : 95, 'rgba(250, 204, 21, 0.30)')
      for (const p of pts.slice(0, mini ? 12 : 28)) {
        p.y += p.vy * (0.7 + p.layer * 0.25)
        p.x += Math.sin(t * 0.0022 + p.ph) * 0.55
        if (p.y < -8) {
          p.y = h + 6
          p.x = focusX + Math.random() * (w - focusX)
        }
        const a = Math.max(0.2, Math.min(1, p.y / h))
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - 1.5, p.y + (mini ? 7 : 12))
        ctx.strokeStyle = `rgba(255, 138, 40, ${a * 0.58})`
        ctx.lineWidth = p.r * 0.75
        ctx.lineCap = 'round'
        ctx.stroke()
        fillGlow(ctx, p.x, p.y, p.r * 2.5, `rgba(250, 180, 35, ${a * 0.5})`)
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r * 0.75, 0, Math.PI * 2)
        ctx.fillStyle = p.i % 3 === 0 ? `rgba(255, 255, 255, ${a})` : `rgba(254, 240, 138, ${a})`
        ctx.fill()
      }
      ctx.restore()
      break
    }

    case 'frost-shards': {
      drawBackdrop(ctx, w, h, 'rgba(56, 189, 248, 0.26)', 'rgba(14, 116, 144, 0.16)', 'rgba(56, 189, 248, 0.03)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      fillGlow(ctx, w * 0.82 + px * 0.4, h * 0.28 + py * 0.3, mini ? 40 : 90, 'rgba(125, 211, 252, 0.28)')
      for (const p of pts.slice(0, mini ? 8 : 20)) {
        p.y += 0.42 + p.layer * 0.18
        p.x += Math.sin(t * 0.0015 + p.ph) * 0.38
        if (p.y > h + 10) {
          p.y = -8
          p.x = focusX + Math.random() * (w - focusX)
        }
        const sz = (mini ? 4.5 : 8) * (0.7 + p.layer * 0.2)
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(t * 0.0012 + p.ph)
        ctx.beginPath()
        ctx.moveTo(0, -sz)
        ctx.lineTo(sz * 0.55, 0)
        ctx.lineTo(0, sz)
        ctx.lineTo(-sz * 0.55, 0)
        ctx.closePath()
        ctx.fillStyle = p.i % 2 === 0 ? 'rgba(224, 242, 254, 0.75)' : 'rgba(56, 189, 248, 0.55)'
        ctx.fill()
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)'
        ctx.lineWidth = 0.8
        ctx.stroke()
        ctx.restore()
      }
      ctx.restore()
      break
    }

    case 'verdant-spores': {
      drawBackdrop(ctx, w, h, 'rgba(74, 222, 128, 0.22)', 'rgba(22, 101, 52, 0.14)', 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const p of pts.slice(0, mini ? 9 : 22)) {
        p.y += p.vy * 0.34
        p.x += Math.sin(t * 0.0016 + p.ph) * 0.48
        if (p.y < -8) {
          p.y = h + 6
          p.x = focusX + Math.random() * (w - focusX)
        }
        const a = 0.35 + 0.6 * Math.abs(Math.sin(t * 0.0022 + p.ph))
        fillGlow(ctx, p.x, p.y, p.r * 3, p.i % 2 ? `rgba(207, 242, 107, ${a * 0.55})` : `rgba(74, 222, 128, ${a * 0.55})`)
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r * 0.65, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(236, 252, 203, ${a})`
        ctx.fill()
      }
      ctx.restore()
      break
    }

    case 'tidal-mist': {
      drawBackdrop(ctx, w, h, 'rgba(56, 189, 248, 0.24)', 'rgba(168, 85, 247, 0.16)', 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let l = 0; l < 3; l++) {
        ctx.beginPath()
        for (let x = focusX * 0.4; x <= w; x += 10) {
          const y = h * (0.46 + l * 0.16) + Math.sin(x * 0.02 + t * (0.002 + l * 0.0004) + l * 2) * (mini ? 7 : 15)
          if (x === focusX * 0.4) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = ['rgba(168, 85, 247, 0.35)', 'rgba(56, 189, 248, 0.35)', 'rgba(125, 211, 252, 0.28)'][l]!
        ctx.lineWidth = mini ? 5 : 8
        ctx.stroke()
        ctx.strokeStyle = ['rgba(216, 180, 254, 0.85)', 'rgba(125, 211, 252, 0.9)', 'rgba(224, 242, 254, 0.78)'][l]!
        ctx.lineWidth = mini ? 1.5 : 2.2
        ctx.stroke()
      }
      ctx.restore()
      break
    }

    case 'court-sparks': {
      drawBackdrop(ctx, w, h, 'rgba(207, 242, 107, 0.20)', 'rgba(74, 222, 128, 0.10)', 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      const prog = (t * 0.00085) % 1
      ctx.beginPath()
      ctx.arc(w * (mini ? 0.56 : 0.78), h * 0.48, (mini ? 5 : 10) + prog * (mini ? 20 : 48), 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(207, 242, 107, ${(1 - prog) * 0.85})`
      ctx.lineWidth = 2
      ctx.stroke()
      for (const p of pts.slice(0, mini ? 7 : 18)) {
        p.x += 2.1
        p.y -= 1.0
        if (p.x > w + 14 || p.y < -14) {
          p.x = focusX + Math.random() * (w - focusX) * 0.45
          p.y = h + 6
        }
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - (mini ? 9 : 16), p.y + (mini ? 4.5 : 8))
        ctx.strokeStyle = 'rgba(207, 242, 107, 0.9)'
        ctx.lineWidth = mini ? 1.5 : 2.2
        ctx.lineCap = 'round'
        ctx.stroke()
      }
      ctx.restore()
      break
    }

    case 'fan-favorite': {
      drawBackdrop(ctx, w, h, 'rgba(251, 113, 133, 0.24)', 'rgba(45, 212, 191, 0.14)', 'rgba(0,0,0,0)')
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (const p of pts.slice(0, mini ? 9 : 22)) {
        p.y += p.vy * 0.62
        if (p.y < -6) {
          p.y = h + 6
          p.x = focusX + Math.random() * (w - focusX)
        }
        const col = p.i % 2 === 0 ? '#fb7185' : '#2dd4bf'
        if (p.i % 4 === 0) {
          drawSparkStar(ctx, p.x, p.y, mini ? 3 : 5, hexToRgba(col, 0.9), p.ph)
        } else {
          fillGlow(ctx, p.x, p.y, p.r * 2.8, hexToRgba(col, 0.55))
        }
      }
      ctx.restore()
      break
    }

    case 'rivalry-clash': {
      drawBackdrop(ctx, w, h, 'rgba(56, 189, 248, 0.22)', 'rgba(251, 113, 133, 0.18)', 'rgba(0,0,0,0)')
      const midX = w * (mini ? 0.52 : 0.76) + px * 0.35
      const midY = h * 0.5 + py * 0.3
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      drawBolt(ctx, focusX * 0.7, midY - 16, midX - 4, midY, t, 1, 5, mini ? 4 : 8, 'rgba(251, 113, 133, 0.45)', 'rgba(255, 228, 230, 0.95)', mini ? 1.4 : 2.1)
      drawBolt(ctx, w, midY + 16, midX + 4, midY, t, 2, 5, mini ? 4 : 8, 'rgba(56, 189, 248, 0.45)', 'rgba(224, 242, 254, 0.95)', mini ? 1.4 : 2.1)
      const pulse = (mini ? 10 : 22) + Math.abs(Math.sin(t * 0.008)) * (mini ? 6 : 12)
      fillGlow(ctx, midX, midY, pulse, 'rgba(254, 240, 138, 0.65)')
      drawSparkStar(ctx, midX, midY, mini ? 5.5 : 10, '#fef08a', t * 0.004)
      ctx.restore()
      break
    }
  }
}
