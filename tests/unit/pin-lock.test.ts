import { describe, expect, it } from 'vitest'
import { LOCK_AFTER, derivePassword, lockedMessage, triesLeft } from '../../supabase/functions/_shared/pin'

describe('PIN helpers (sign-in Edge Function)', () => {
  it('derives the Auth password as HMAC-SHA256(pepper, "id:pin") in hex', async () => {
    expect(await derivePassword('k', 'id', '123456')).toBe('3cef6d67d20288c605582dfad75c051744a28173813fc74739abebc84e4cf602')
  })
  it('different PINs give different passwords', async () => {
    expect(await derivePassword('k', 'id', '123456')).not.toBe(await derivePassword('k', 'id', '123457'))
  })
  it('counts tries left after a wrong PIN', () => {
    expect(LOCK_AFTER).toBe(5)
    expect(triesLeft(1)).toBe(4)
    expect(triesLeft(4)).toBe(1)
    expect(triesLeft(9)).toBe(0)
  })
  it('says how many minutes are left on a lock, rounded up', () => {
    expect(lockedMessage(900)).toBe('Too many wrong PINs. Try again in 15 minutes.')
    expect(lockedMessage(61)).toBe('Too many wrong PINs. Try again in 2 minutes.')
    expect(lockedMessage(30)).toBe('Too many wrong PINs. Try again in 1 minute.')
  })
})
