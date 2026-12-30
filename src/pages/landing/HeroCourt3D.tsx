/**
 * Tactile 3D WebGL2 hero stage built in OGL (~15 kB gzip):
 * Raymarched perforated chartreuse pickleball + matte-carbon/orange paddle
 * hovering over glowing perspective court lines, reacting smoothly to pointer
 * tilt and scroll depth. Falls back cleanly to <HeroArt /> when WebGL is
 * unavailable or prefers-reduced-motion is active.
 */
import { Mesh, Program, Renderer, Triangle } from 'ogl'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { DEMO } from './demo'
import { HeroArt } from './HeroArt'
import { NumberTicker } from './MagicAccents'
import { reducedMotion, useInView, useLoop } from './motion'

const VERTEX = /* glsl */ `
attribute vec2 uv;
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`

const FRAGMENT = /* glsl */ `
precision highp float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uScroll;
uniform float uLight;

varying vec2 vUv;

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

// 18-direction symmetry for realistic pickleball holes
float holeField(vec3 p) {
  vec3 a = abs(p);
  float d = 1e5;
  // 6 axial holes
  vec3 n1 = vec3(1.0, 0.0, 0.0);
  vec3 n2 = vec3(0.0, 1.0, 0.0);
  vec3 n3 = vec3(0.0, 0.0, 1.0);
  d = min(d, length(a - n1 * dot(a, n1)));
  d = min(d, length(a - n2 * dot(a, n2)));
  d = min(d, length(a - n3 * dot(a, n3)));
  // 8 corner diagonals
  vec3 nd = normalize(vec3(1.0, 1.0, 1.0));
  d = min(d, length(a - nd * dot(a, nd)));
  // 12 edge diagonals
  vec3 e1 = normalize(vec3(1.0, 1.0, 0.0));
  vec3 e2 = normalize(vec3(1.0, 0.0, 1.0));
  vec3 e3 = normalize(vec3(0.0, 1.0, 1.0));
  d = min(d, length(a - e1 * dot(a, e1)));
  d = min(d, length(a - e2 * dot(a, e2)));
  d = min(d, length(a - e3 * dot(a, e3)));
  return d;
}

// Returns vec2(distance, materialId)
// 1.0 = ball outer, 2.0 = ball inner core, 3.0 = paddle carbon face, 4.0 = paddle orange rim, 5.0 = grip, 6.0 = court floor
vec2 mapScene(vec3 p) {
  vec2 res = vec2(1e5, 0.0);

  // --- Pickleball (foreground right-center, hovering & rotating) ---
  vec3 bp = p - vec3(0.28, 0.16 + sin(uTime * 1.6) * 0.07 - uScroll * 0.15, 0.35);
  bp.xz *= rot(uTime * 0.48 + uPointer.x * 0.55);
  bp.yz *= rot(0.35 + uPointer.y * 0.45 + uScroll * 0.3);

  float outerSphere = length(bp) - 0.66;
  float innerShell = -(length(bp) - 0.56);
  float holes = -(holeField(bp) - 0.115);
  float perforatedShell = max(max(outerSphere, innerShell), holes);
  float innerCore = length(bp) - 0.545;

  if (perforatedShell < res.x) res = vec2(perforatedShell, 1.0);
  if (innerCore < res.x) res = vec2(innerCore, 2.0);

  // --- Carbon-Fiber Paddle (angled behind left) ---
  vec3 pp = p - vec3(-0.62, 0.18 + cos(uTime * 1.25) * 0.05 + uScroll * 0.1, -0.35);
  pp.xy *= rot(-0.34 - uPointer.x * 0.18);
  pp.xz *= rot(0.42 + uPointer.x * 0.35);
  pp.yz *= rot(-0.14 + uPointer.y * 0.25);

  float paddleOuter = sdRoundBox(pp - vec3(0.0, 0.28, 0.0), vec3(0.42, 0.52, 0.032), 0.045);
  float paddleFace = sdRoundBox(pp - vec3(0.0, 0.28, 0.0), vec3(0.39, 0.49, 0.042), 0.038);
  float grip = sdCapsule(pp, vec3(0.0, -0.24, 0.0), vec3(0.0, -0.82, 0.0), 0.075);

  if (paddleOuter < res.x) res = vec2(paddleOuter, 4.0);
  if (paddleFace < res.x) res = vec2(paddleFace, 3.0);
  if (grip < res.x) res = vec2(grip, 5.0);

  // --- Court floor plane ---
  float floorD = p.y + 1.25;
  if (floorD < res.x) res = vec2(floorD, 6.0);

  return res;
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.0025, -0.0025);
  return normalize(
    e.xyy * mapScene(p + e.xyy).x +
    e.yyx * mapScene(p + e.yyx).x +
    e.yxy * mapScene(p + e.yxy).x +
    e.xxx * mapScene(p + e.xxx).x
  );
}

float calcAO(vec3 pos, vec3 nor) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.03 + 0.11 * float(i);
    float d = mapScene(pos + h * nor).x;
    occ += (h - d) * sca;
    sca *= 0.72;
  }
  return clamp(1.0 - 2.4 * occ, 0.15, 1.0);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution.xy) / min(uResolution.x, uResolution.y);

  // Camera with subtle pointer orbit
  vec3 ro = vec3(uPointer.x * 0.25, 0.35 + uPointer.y * 0.16, 3.15);
  vec3 ta = vec3(-0.08, 0.02, 0.0);
  vec3 cw = normalize(ta - ro);
  vec3 cu = normalize(cross(cw, vec3(0.0, 1.0, 0.0)));
  vec3 cv = cross(cu, cw);
  vec3 rd = normalize(uv.x * cu + uv.y * cv + 1.65 * cw);

  // Theme-aware court backdrop
  vec3 bgDark = mix(vec3(0.067, 0.075, 0.067), vec3(0.11, 0.17, 0.11), smoothstep(-0.6, 0.8, -uv.y));
  vec3 bgLight = mix(vec3(0.953, 0.961, 0.941), vec3(0.87, 0.92, 0.85), smoothstep(-0.6, 0.8, -uv.y));
  vec3 bg = mix(bgDark, bgLight, uLight);

  // Subtle court aura glow behind hero objects
  float halo = exp(-3.2 * dot(uv - vec2(0.05, 0.05), uv - vec2(0.05, 0.05)));
  bg += mix(vec3(0.81, 0.95, 0.42) * 0.11, vec3(0.36, 0.68, 0.23) * 0.08, uLight) * halo;

  float t = 0.0;
  float mat = 0.0;
  for (int i = 0; i < 72; i++) {
    vec3 p = ro + rd * t;
    vec2 h = mapScene(p);
    if (h.x < 0.0022 || t > 11.0) {
      mat = h.x < 0.0022 ? h.y : 0.0;
      break;
    }
    t += h.x;
  }

  vec3 col = bg;
  if (mat > 0.5) {
    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p);
    float ao = calcAO(p, n);

    vec3 keyDir = normalize(vec3(0.65, 0.85, 0.72));
    vec3 rimDir = normalize(vec3(-0.8, 0.45, -0.5));
    float diff = max(dot(n, keyDir), 0.0);
    float rim = pow(clamp(1.0 - max(dot(n, -rd), 0.0), 0.0, 1.0), 3.0);
    float spec = pow(max(dot(reflect(-keyDir, n), -rd), 0.0), 36.0);
    float backRim = max(dot(n, rimDir), 0.0);

    vec3 albedo = vec3(0.812, 0.949, 0.420); // #cff26b ball
    float specStrength = 0.42;

    if (mat < 1.5) {
      // Chartreuse pickleball outer shell
      albedo = vec3(0.812, 0.949, 0.420);
      specStrength = 0.45;
    } else if (mat < 2.5) {
      // Deep shaded interior through holes
      albedo = vec3(0.36, 0.50, 0.14);
      specStrength = 0.08;
    } else if (mat < 3.5) {
      // Matte carbon weave face
      float weave = 0.92 + 0.08 * sin(p.x * 70.0) * sin(p.y * 70.0);
      albedo = vec3(0.11, 0.13, 0.11) * weave;
      specStrength = 0.55;
    } else if (mat < 4.5) {
      // Paddle orange edge guard (#ff7a2f)
      albedo = vec3(1.0, 0.478, 0.184);
      specStrength = 0.35;
    } else if (mat < 5.5) {
      // Ribbed grip
      float rib = 0.88 + 0.12 * sin(p.y * 55.0);
      albedo = vec3(0.10, 0.11, 0.10) * rib;
      specStrength = 0.18;
    } else {
      // Glowing court floor grid
      vec2 gp = p.xz;
      float lineX = smoothstep(0.032, 0.008, abs(fract(gp.x * 0.55 + 0.5) - 0.5));
      float lineZ = smoothstep(0.032, 0.008, abs(fract(gp.y * 0.55 + 0.5) - 0.5));
      float kitchen = smoothstep(0.05, 0.01, abs(gp.y - 0.1));
      float grid = max(max(lineX, lineZ) * 0.45, kitchen * 0.85);
      float fade = exp(-0.18 * dot(gp, gp));
      vec3 baseFloor = mix(vec3(0.09, 0.13, 0.095), vec3(0.86, 0.90, 0.84), uLight);
      vec3 lineCol = mix(vec3(0.812, 0.949, 0.420), vec3(0.18, 0.44, 0.12), uLight);
      albedo = mix(baseFloor, lineCol, grid * fade);
      // Contact shadow under ball and paddle
      float shBall = smoothstep(0.1, 1.15, length(gp - vec2(0.28, 0.35)));
      float shPad = smoothstep(0.1, 1.25, length(gp - vec2(-0.62, -0.35)));
      albedo *= (0.52 + 0.48 * shBall * shPad);
      specStrength = 0.12;
    }

    vec3 lit = albedo * (0.28 + 0.78 * diff) * ao;
    lit += vec3(0.95, 0.98, 0.88) * spec * specStrength;
    lit += vec3(0.812, 0.949, 0.420) * rim * (mat > 5.5 ? 0.04 : 0.28);
    lit += vec3(0.36, 0.68, 0.23) * backRim * 0.16;

    // Distance fog into backdrop
    float fog = 1.0 - exp(-0.042 * t * t);
    col = mix(lit, bg, clamp(fog, 0.0, 1.0));
  }

  // Soft vignette & gamma
  col = pow(clamp(col, 0.0, 1.0), vec3(0.94));
  gl_FragColor = vec4(col, 1.0);
}
`

export interface HeroCourt3DProps {
  pointerRef: RefObject<{ x: number; y: number }>
  scrollRef: RefObject<number>
}

export function HeroCourt3D({ pointerRef, scrollRef }: HeroCourt3DProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasHostRef = useRef<HTMLDivElement>(null)
  const [fallback, setFallback] = useState(() => reducedMotion())

  useEffect(() => {
    if (fallback) return
    const host = canvasHostRef.current
    const stage = stageRef.current
    if (!host || !stage) return

    const probe = document.createElement('canvas')
    const probeGl = probe.getContext('webgl2') || probe.getContext('webgl')
    if (!probeGl) {
      setFallback(true)
      return
    }
    probeGl.getExtension('WEBGL_lose_context')?.loseContext()

    let renderer: Renderer
    let geometry: Triangle
    let program: Program
    let mesh: Mesh
    const isLight = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 1 : 0)
    const uniforms = {
      uTime: { value: 0 },
      uResolution: { value: [1, 1] },
      uPointer: { value: [0, 0] },
      uScroll: { value: 0 },
      uLight: { value: isLight() },
    }
    try {
      renderer = new Renderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      })
      if (!renderer.gl || renderer.gl.isContextLost()) {
        setFallback(true)
        return
      }
      geometry = new Triangle(renderer.gl)
      program = new Program(renderer.gl, { vertex: VERTEX, fragment: FRAGMENT, uniforms })
      if (!program.program || !renderer.gl.getProgramParameter(program.program, renderer.gl.LINK_STATUS)) {
        geometry.remove()
        program.remove()
        renderer.gl.getExtension('WEBGL_lose_context')?.loseContext()
        setFallback(true)
        return
      }
      mesh = new Mesh(renderer.gl, { geometry, program })
    } catch {
      setFallback(true)
      return
    }
    const gl = renderer.gl

    const canvas = gl.canvas as HTMLCanvasElement
    canvas.className = 'pointer-events-none absolute inset-0 h-full w-full rounded-[1.75rem]'
    canvas.setAttribute('aria-hidden', 'true')
    host.appendChild(canvas)

    const resize = () => {
      const w = Math.max(1, stage.clientWidth)
      const h = Math.max(1, stage.clientHeight)
      renderer.setSize(w, h)
      uniforms.uResolution.value = [gl.drawingBufferWidth, gl.drawingBufferHeight]
    }
    resize()
    window.addEventListener('resize', resize)

    const onContextLost = (e: Event) => {
      e.preventDefault()
      setFallback(true)
    }
    canvas.addEventListener('webglcontextlost', onContextLost)

    const themeObs = new MutationObserver(() => {
      uniforms.uLight.value = isLight()
    })
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    let raf = 0
    let visible = true
    let last = performance.now()
    let curX = 0
    let curY = 0
    let curScroll = 0

    const renderFrame = (now: number) => {
      if (!visible) {
        raf = 0
        return
      }
      raf = requestAnimationFrame(renderFrame)
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      uniforms.uTime.value += dt

      const target = pointerRef.current
      const ease = 1 - Math.exp(-dt * 7)
      curX += (target.x - curX) * ease
      curY += (target.y - curY) * ease
      curScroll += (scrollRef.current - curScroll) * ease

      uniforms.uPointer.value = [curX, curY]
      uniforms.uScroll.value = curScroll
      renderer.render({ scene: mesh })
    }

    const startLoop = () => {
      if (raf !== 0) return
      last = performance.now()
      raf = requestAnimationFrame(renderFrame)
    }
    const stopLoop = () => {
      if (raf === 0) return
      cancelAnimationFrame(raf)
      raf = 0
    }

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            visible = entries.some((e) => e.isIntersecting)
            if (visible) startLoop()
            else stopLoop()
          })
        : null
    io?.observe(stage)
    startLoop()

    return () => {
      stopLoop()
      io?.disconnect()
      themeObs.disconnect()
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      geometry.remove()
      program.remove()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      if (canvas.parentNode === host) host.removeChild(canvas)
    }
  }, [fallback, pointerRef, scrollRef])

  if (fallback) return <HeroArt />

  return (
    <div
      ref={stageRef}
      className="relative mx-auto h-[17rem] w-full max-w-[30rem] select-none overflow-hidden rounded-[1.75rem] border border-line/70 bg-surface shadow-[var(--pk-shadow-phone)] sm:h-[22rem] lg:aspect-[4/5] lg:h-auto"
      aria-hidden
    >
      <div ref={canvasHostRef} className="pointer-events-none absolute inset-0" />
      <HeroHudScore />
      <HeroHudRank />
    </div>
  )
}

function HeroHudScore() {
  const m = DEMO.heroMatch
  const [ref, inView] = useInView<HTMLDivElement>()
  const a = m.scoreA + useLoop(5, 2400, inView)
  return (
    <div
      ref={ref}
      data-ui
      data-animate="hero-score"
      className="absolute right-3 bottom-3 left-3 rounded-2xl border border-line/60 bg-page/88 p-3.5 text-text backdrop-blur-md sm:right-auto sm:w-[64%] lg:bottom-4 lg:left-4 lg:p-4"
    >
      <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
        <span className="text-muted">Match {m.number} · Court {m.court}</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-paddle px-2 py-0.5 text-ink">
          <span className="live-dot">●</span> Live
        </span>
      </div>
      <div className="mt-1.5 grid grid-cols-[1fr_auto] items-center gap-x-3">
        <span className="truncate text-sm font-extrabold">{m.teamA}</span>
        <span key={a} className="brand-display numeric animate-[pop_240ms_var(--ease-snap)] text-[2.5rem] text-accent lg:text-5xl">
          {a}
        </span>
        <span className="truncate text-sm font-bold text-muted">{m.teamB}</span>
        <span className="brand-display numeric text-[2.5rem] text-muted lg:text-5xl">{m.scoreB}</span>
      </div>
    </div>
  )
}

function HeroHudRank() {
  return (
    <div
      data-ui
      data-animate="hero-rank"
      className="absolute top-3 right-3 hidden rounded-2xl border border-line/60 bg-page/85 p-3.5 text-text backdrop-blur-md sm:block lg:top-4 lg:right-4"
    >
      <p className="text-xs font-extrabold text-muted">PickleRank</p>
      <p className="mt-0.5 flex items-baseline gap-2">
        <NumberTicker value={DEMO.leaderRating} from={1000} className="brand-display text-4xl text-text" />
        <span className="text-xs font-extrabold text-accent">▲ {DEMO.delta}</span>
      </p>
      <div className="mt-1.5 flex gap-1">
        {['W', 'W', 'L', 'W'].map((r, i) => (
          <span
            key={i}
            className={`grid size-5 place-items-center rounded text-xs font-black ${
              r === 'W' ? 'bg-pickle text-ink' : 'bg-raised text-muted'
            }`}
          >
            {r}
          </span>
        ))}
      </div>
    </div>
  )
}
