import { describe, expect, it } from 'vitest'
import { b64url, encryptPayload, fromB64url, parseVapidJwk, publicKeyOf, vapidAuthorization } from '../../supabase/functions/_shared/webpush'

const enc = new TextEncoder()
const subtle = crypto.subtle
const concat = (...xs: Uint8Array[]) => {
  const out = new Uint8Array(xs.reduce((n, x) => n + x.length, 0))
  let i = 0
  for (const x of xs) { out.set(x, i); i += x.length }
  return out
}
const hmac = async (key: Uint8Array, data: Uint8Array) =>
  new Uint8Array(await subtle.sign('HMAC', await subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data as BufferSource))

/** The browser's side of RFC 8291: decrypt what the server sent. */
async function decrypt(body: Uint8Array, ua: CryptoKeyPair, uaPublic: Uint8Array, authSecret: Uint8Array): Promise<string> {
  const salt = body.slice(0, 16)
  const idlen = body[20]!
  const asPublic = body.slice(21, 21 + idlen)
  const ciphertext = body.slice(21 + idlen)
  const asKey = await subtle.importKey('raw', asPublic as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256))
  const prkKey = await hmac(authSecret, ecdh)
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16)
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12)
  const key = await subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['decrypt'])
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, key, ciphertext as BufferSource))
  expect(plain[plain.length - 1]).toBe(2) // last-record delimiter
  return new TextDecoder().decode(plain.slice(0, -1))
}

describe('web push', () => {
  it('encrypts a payload the browser can decrypt (RFC 8291 aes128gcm)', async () => {
    const ua = (await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
    const uaPublic = new Uint8Array(await subtle.exportKey('raw', ua.publicKey))
    const authSecret = crypto.getRandomValues(new Uint8Array(16))
    const body = await encryptPayload('{"title":"Head to Court 2"}', { p256dh: b64url(uaPublic), auth: b64url(authSecret) })
    expect(new DataView(body.buffer, body.byteOffset).getUint32(16)).toBe(4096)
    expect(await decrypt(body, ua, uaPublic, authSecret)).toBe('{"title":"Head to Court 2"}')
  })

  it('the decryption used above reads the RFC 8291 Appendix A example', async () => {
    // So encrypt/decrypt can't share one mistake: decrypt the standard's own message.
    const uaPublic = fromB64url('BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4')
    const privateKey = await subtle.importKey('jwk', {
      kty: 'EC', crv: 'P-256', d: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94', x: b64url(uaPublic.slice(1, 33)), y: b64url(uaPublic.slice(33)),
    }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])
    const body = fromB64url('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
    const ua = { privateKey, publicKey: privateKey } as CryptoKeyPair
    expect(await decrypt(body, ua, uaPublic, fromB64url('BTBZMqHH6r4Tts7J_aSIgg'))).toBe('When I grow up, I want to be a watermelon')
  })

  it('signs a VAPID token for the push service origin', async () => {
    const pair = (await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
    const jwk = await subtle.exportKey('jwk', pair.privateKey)
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', jwk, 'https://pickle-hq.vercel.app', 1_800_000_000)
    const m = /^vapid t=([^,]+), k=(.+)$/.exec(header)!
    expect(m[2]).toBe(publicKeyOf(jwk))
    expect(fromB64url(m[2]!)).toHaveLength(65)
    const [h, p, sig] = m[1]!.split('.')
    expect(JSON.parse(new TextDecoder().decode(fromB64url(p!)))).toEqual({ aud: 'https://fcm.googleapis.com', exp: 1_800_000_000 + 12 * 3600, sub: 'https://pickle-hq.vercel.app' })
    const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, fromB64url(sig!) as BufferSource, enc.encode(`${h}.${p}`))
    expect(ok).toBe(true)
  })
})

describe('reading the VAPID_PRIVATE_JWK secret', () => {
  const key = { kty: 'EC', crv: 'P-256', d: 'ddd', x: 'xxx', y: 'yyy' }
  const raw = JSON.stringify(key)
  it('accepts the JSON key, and the usual paste slips around it', () => {
    for (const v of [raw, ` ${raw}\n`, `VAPID_PRIVATE_JWK=${raw}`, `'${raw}'`, `"${raw}"`]) {
      expect(parseVapidJwk(v)).toEqual({ jwk: key })
    }
  })
  it('says what is wrong without echoing the value', () => {
    expect(parseVapidJwk(undefined)).toEqual({ problem: 'VAPID_PRIVATE_JWK is not set.' })
    expect(parseVapidJwk('BL64abc')).toEqual({ problem: 'VAPID_PRIVATE_JWK is not JSON: paste the {...} after the = sign.' })
    expect(parseVapidJwk(JSON.stringify({ kty: 'EC', x: 'x', y: 'y' }))).toEqual({ problem: 'VAPID_PRIVATE_JWK is missing the private part ("d").' })
  })
})
