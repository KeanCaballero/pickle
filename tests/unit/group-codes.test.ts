import { describe, expect, it } from 'vitest'
import { CODE_ALPHABET, generateCode, normalizeCode } from '../../supabase/functions/_shared/codes'

describe('group codes', () => {
  it('uses 31 unambiguous characters', () => {
    expect(CODE_ALPHABET).toBe('ABCDEFGHJKMNPQRSTUVWXYZ23456789')
  })
  it('makes 6-character codes from the alphabet', () => {
    for (let i = 0; i < 1000; i++) {
      const bytes = crypto.getRandomValues(new Uint8Array(32))
      expect(generateCode(bytes)).toMatch(/^[A-HJKMNP-Z2-9]{6}$/)
    }
  })
  it('skips bytes >= 248 so every character is equally likely', () => {
    // 248 = 31 * 8: bytes 248..255 would bias the first 8 characters.
    const bytes = new Uint8Array([255, 248, 0, 1, 2, 3, 4, 30])
    expect(generateCode(bytes)).toBe('ABCDE9')
  })
  it('throws when it runs out of usable bytes', () => {
    expect(() => generateCode(new Uint8Array([250, 251, 0]))).toThrow()
  })
  it('normalizes what people type', () => {
    expect(normalizeCode(' ab-c 2d3 ')).toBe('ABC2D3')
  })
})
