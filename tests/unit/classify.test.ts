import { describe, expect, it } from 'vitest'
import { classify } from '../../src/sync/transport'

describe('classify', () => {
  it.each([
    [401, undefined, 'auth'],
    [401, 'PGRST301', 'auth'],
    [403, '42501', 'rejected'],
    [409, '23505', 'rejected'],
    [400, '23503', 'rejected'],
    [400, '22P02', 'rejected'],
    [400, undefined, 'rejected'],
    [408, undefined, 'network'],
    [429, undefined, 'network'],
    [500, undefined, 'network'],
    [503, undefined, 'network'],
    [undefined, undefined, 'network'],
  ] as const)('status %s code %s → %s', (status, code, kind) => {
    expect(classify(status, code)).toBe(kind)
  })
})
