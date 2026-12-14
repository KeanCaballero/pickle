import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cssRule, grepSrc } from './srcScan'

const BRAND = [/pages\/landing\//, /LandingPage\.tsx/, /Logo\.tsx/]

describe('type rules (M9)', () => {
  it('no uppercase utility outside the landing page and logo', () => {
    expect(grepSrc(/(?<![\w-])uppercase(?![\w-])/, { exclude: BRAND })).toEqual([])
  })

  it('condensed type only on brand moments', () => {
    const css = readFileSync('src/index.css', 'utf8')
    expect(cssRule(css, '.display')).not.toMatch(/wdth' 62|uppercase/)
    expect(cssRule(css, '.brand-display')).toMatch(/wdth' 62/)
    expect(cssRule(css, '.btn')).not.toMatch(/uppercase/)
    expect(grepSrc(/brand-display/).every((l) => BRAND.some((b) => b.test(l)))).toBe(true)
  })

  it('nothing smaller than 12px in the app (the landing page phone illustration is a picture)', () => {
    expect(grepSrc(/text-\[0\.[0-6]\d*rem\]|text-\[(8|9|10|11)px\]/, { exclude: [/pages\/landing\//, /LandingPage\.tsx/] })).toEqual([])
  })

  it('no emoji in app controls or labels (avatars and landing excepted)', () => {
    expect(grepSrc(/🏆|🪙|🔔|🥇|🥈|🥉/u, { exclude: [/pages[\\/]landing/, /LandingPage\.tsx/, /^\s*(\/\*\*|\*|\/\/)/] })).toEqual([])
  })
})
