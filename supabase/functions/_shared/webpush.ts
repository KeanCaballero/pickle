// Web Push with WebCrypto only (no library): VAPID (RFC 8292, ES256) and
// message encryption (RFC 8291, aes128gcm). No Deno globals, so the app's
// unit tests cover it.

export interface PushSubscriptionKeys { p256dh: string; auth: string }
export interface PushTarget extends PushSubscriptionKeys { endpoint: string }

const subtle = crypto.subtle
const te = new TextEncoder()

export function b64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export function fromB64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
function concat(...xs: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(xs.reduce((n, x) => n + x.length, 0))
  let i = 0
  for (const x of xs) {
    out.set(x, i)
    i += x.length
  }
  return out
}
async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await subtle.sign('HMAC', k, data as BufferSource))
}

/** The VAPID public key (uncompressed point, base64url) of a private JWK. */
export const publicKeyOf = (jwk: JsonWebKey) => b64url(concat(new Uint8Array([4]), fromB64url(jwk.x!), fromB64url(jwk.y!)))

/** `Authorization` header value for one push service. */
export async function vapidAuthorization(endpoint: string, jwk: JsonWebKey, subject: string, now = Math.floor(Date.now() / 1000)): Promise<string> {
  const key = await subtle.importKey('jwk', { ...jwk, key_ops: ['sign'] }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const part = (o: unknown) => b64url(te.encode(JSON.stringify(o)))
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: now + 12 * 3600, sub: subject })}`
  const sig = new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(unsigned)))
  return `vapid t=${unsigned}.${b64url(sig)}, k=${publicKeyOf(jwk)}`
}

/** One aes128gcm record: salt | rs | idlen | server public key | ciphertext. */
export async function encryptPayload(text: string, keys: PushSubscriptionKeys): Promise<Uint8Array> {
  const uaPublic = fromB64url(keys.p256dh)
  const authSecret = fromB64url(keys.auth)
  const as = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
  const asPublic = new Uint8Array(await subtle.exportKey('raw', as.publicKey))
  const uaKey = await subtle.importKey('raw', uaPublic as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256))

  const one = new Uint8Array([1])
  const ikm = await hmac(await hmac(authSecret, ecdh), concat(te.encode('WebPush: info\0'), uaPublic, asPublic, one))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, concat(te.encode('Content-Encoding: aes128gcm\0'), one))).slice(0, 16)
  const nonce = (await hmac(prk, concat(te.encode('Content-Encoding: nonce\0'), one))).slice(0, 12)

  const key = await subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt'])
  const plain = concat(te.encode(text), new Uint8Array([2]))
  const cipher = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, key, plain as BufferSource))

  const header = new Uint8Array(21)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, 4096)
  header[20] = asPublic.length
  return concat(header, asPublic, cipher)
}

/** Sends one message; returns the push service's HTTP status (404/410 = gone). */
export async function sendPush(target: PushTarget, payload: unknown, jwk: JsonWebKey, subject: string, ttlSeconds = 600): Promise<number> {
  const body = await encryptPayload(JSON.stringify(payload), target)
  const res = await fetch(target.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(target.endpoint, jwk, subject),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: 'high',
    },
    body: body as BodyInit,
  })
  await res.body?.cancel()
  return res.status
}

/**
 * Reads the VAPID_PRIVATE_JWK secret. Forgives the usual paste slips (the
 * `NAME=` prefix, wrapping quotes, spaces) and says what's wrong otherwise,
 * without ever echoing the value.
 */
export function parseVapidJwk(raw: string | undefined): { jwk: JsonWebKey } | { problem: string } {
  let v = (raw ?? '').trim()
  if (!v) return { problem: 'VAPID_PRIVATE_JWK is not set.' }
  v = v.replace(/^VAPID_PRIVATE_JWK\s*=\s*/, '').trim()
  if (/^(['"]).*\1$/s.test(v)) v = v.slice(1, -1).trim()
  let jwk: JsonWebKey
  try {
    jwk = JSON.parse(v) as JsonWebKey
  } catch {
    return { problem: 'VAPID_PRIVATE_JWK is not JSON: paste the {...} after the = sign.' }
  }
  if (!jwk || typeof jwk !== 'object' || !jwk.d) return { problem: 'VAPID_PRIVATE_JWK is missing the private part ("d").' }
  if (!jwk.x || !jwk.y) return { problem: 'VAPID_PRIVATE_JWK is missing "x" or "y".' }
  return { jwk }
}
