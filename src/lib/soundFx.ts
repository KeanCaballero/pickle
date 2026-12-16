/**
 * Zero-asset Web Audio API court SFX synthesizer (M26).
 * Plays crisp tactile court chimes, side-out clicks, match-point pings,
 * referee whistles, and tournament champion fanfares offline.
 */
import type { CourtSfxKind } from '../domain/announcer'

let sharedCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  const Ctor = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedCtx) sharedCtx = new Ctor()
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {})
  }
  return sharedCtx
}

function tone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.14,
  endFreq?: number,
) {
  const now = ctx.currentTime + startOffset
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration)
  }
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export function playCourtSfx(kind: CourtSfxKind) {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    switch (kind) {
      case 'point':
        tone(ctx, 660, 0, 0.09, 'triangle', 0.11, 880)
        break
      case 'sideout':
        tone(ctx, 520, 0, 0.08, 'sine', 0.1)
        tone(ctx, 390, 0.09, 0.11, 'sine', 0.1)
        break
      case 'gamepoint':
        tone(ctx, 587.33, 0, 0.1, 'triangle', 0.12)
        tone(ctx, 880, 0.1, 0.18, 'triangle', 0.14)
        break
      case 'whistle':
        tone(ctx, 2600, 0, 0.12, 'sine', 0.08, 2850)
        tone(ctx, 2750, 0.15, 0.16, 'sine', 0.09, 2500)
        break
      case 'roulette':
        tone(ctx, 440, 0, 0.08, 'triangle', 0.1)
        tone(ctx, 554.37, 0.08, 0.08, 'triangle', 0.11)
        tone(ctx, 659.25, 0.16, 0.12, 'triangle', 0.12)
        tone(ctx, 880, 0.26, 0.2, 'triangle', 0.14)
        break
      case 'fanfare':
        tone(ctx, 523.25, 0, 0.11, 'triangle', 0.14)
        tone(ctx, 659.25, 0.11, 0.11, 'triangle', 0.14)
        tone(ctx, 783.99, 0.22, 0.12, 'triangle', 0.15)
        tone(ctx, 1046.5, 0.34, 0.38, 'triangle', 0.17)
        break
    }
  } catch {
    // Ignore audio context restrictions when autoplay is blocked
  }
}
