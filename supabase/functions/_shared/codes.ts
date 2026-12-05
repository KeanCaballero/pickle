// Group codes: 6 characters with no look-alikes (no 0/O, 1/I/L). Pure, so the
// app's unit tests can import it.

export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const LIMIT = 248 // 31 * 8: bytes at or above this would bias the alphabet

/** Build a code from random bytes (rejection sampling, bytes used in order). */
export function generateCode(randomBytes: Uint8Array): string {
  let code = ''
  for (const b of randomBytes) {
    if (b >= LIMIT) continue
    code += CODE_ALPHABET[b % CODE_ALPHABET.length]
    if (code.length === 6) return code
  }
  throw new Error('not enough random bytes')
}

export const newCode = () => generateCode(crypto.getRandomValues(new Uint8Array(32)))

/** What people type → stored form: uppercase, no spaces or dashes. */
export const normalizeCode = (input: string) => input.toUpperCase().replace(/[\s-]/g, '')
