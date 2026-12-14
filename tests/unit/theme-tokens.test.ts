import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { grepSrc, offenders } from './srcScan'

describe('theme tokens (M9)', () => {
  it('bright fills always carry ink text', () => {
    expect(offenders(/\bbg-(ball|paddle|pickle)\b(?!\/)/, /\btext-(court|chalk|text)\b/)).toEqual([])
  })

  it('yellow is never used as text, border, ring or stroke (use accent)', () => {
    expect(grepSrc(/\b(text|border|ring|outline|stroke)-ball\b/)).toEqual([])
  })

  it('orange and green text use the theme-aware names', () => {
    expect(grepSrc(/\b(text|border|stroke)-(paddle|pickle)\b/)).toEqual([])
  })

  it('light theme defines every token', () => {
    const css = readFileSync('src/index.css', 'utf8')
    for (const t of ['page', 'surface', 'raised', 'line', 'text', 'muted', 'accent', 'win', 'live', 'fault'])
      expect(css).toMatch(new RegExp(`\\[data-theme='light'\\][^}]*--pk-${t}:`, 's'))
  })

  it('status text colors are readable (4.5:1) on every background, in both themes', () => {
    const css = readFileSync('src/index.css', 'utf8')
    const block = (sel: string) => css.slice(css.indexOf(sel), css.indexOf('}', css.indexOf(sel)))
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05) }
    const low: string[] = []
    for (const [theme, sel] of [['dark', ':root'], ['light', "[data-theme='light']"]] as const) {
      const b = block(sel)
      const v = (t: string) => b.match(new RegExp(`--pk-${t}:\\s*(#[0-9a-fA-F]{6})`))![1]!
      for (const fg of ['text', 'muted', 'win', 'live'])
        for (const bg of ['page', 'surface', 'raised'])
          if (ratio(v(fg), v(bg)) < 4.5) low.push(`${theme} ${fg} on ${bg}: ${ratio(v(fg), v(bg)).toFixed(2)}`)
    }
    expect(low).toEqual([])
  })
})
