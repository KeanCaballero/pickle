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
})
