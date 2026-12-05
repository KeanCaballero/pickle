// Makes the Web Push (VAPID) key pair for M7 alerts.
//   node scripts/make-vapid-keys.mjs
// Writes vapid-keys.local (git-ignored). Paste its private JWK line into the
// Supabase Edge Function secret VAPID_PRIVATE_JWK; the public key goes in
// src/lib/push.ts (it is public). Refuses to overwrite: new keys would cut off
// every device that already turned alerts on.
import { existsSync, writeFileSync } from 'node:fs'

const OUT = 'vapid-keys.local'
if (existsSync(OUT)) {
  console.error(`${OUT} already exists; not replacing it.`)
  process.exit(1)
}
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
const publicKey = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url')
const privateJwk = JSON.stringify({ kty: jwk.kty, crv: jwk.crv, d: jwk.d, x: jwk.x, y: jwk.y })
writeFileSync(OUT, `VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_JWK=${privateJwk}\n`, { mode: 0o600 })
console.log(`Wrote ${OUT}.\nPublic key: ${publicKey}`)
