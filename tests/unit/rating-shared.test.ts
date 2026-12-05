import { describe, expect, it } from 'vitest'
import server from '../../supabase/functions/_shared/rating.ts?raw'
import client from '../../src/domain/rating.ts?raw'

describe('shared rating code', () => {
  it('server copy is byte-identical', () => {
    expect(server).toBe(client)
  })
  it('rating.ts has no imports', () => {
    expect(/^import /m.test(client)).toBe(false)
  })
})
