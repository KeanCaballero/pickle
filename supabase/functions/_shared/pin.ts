// PIN helpers shared by create-profile, sign-in and reset-pin. Pure (no Deno
// globals) so the app's unit tests can import it.
//
// The Supabase Auth password is NOT the PIN: it's HMAC-SHA256(PIN_PEPPER,
// "<player_id>:<pin>"). Without the server-only pepper, guessing PINs straight
// against Supabase Auth gets nowhere, so the lock in sign-in can't be skipped.
// The lock itself lives in SQL (public.reserve_pin_attempt) so it's atomic.

export const LOCK_AFTER = 5

export async function derivePassword(pepper: string, playerId: string, pin: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${playerId}:${pin}`))
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Tries left after `failures` wrong PINs in a row. */
export const triesLeft = (failures: number) => Math.max(0, LOCK_AFTER - failures)

export function lockedMessage(retryAfterSec: number): string {
  const min = Math.max(1, Math.ceil(retryAfterSec / 60))
  return `Too many wrong PINs. Try again in ${min} minute${min === 1 ? '' : 's'}.`
}
