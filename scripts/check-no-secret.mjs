// Fails (exit 1) if any built file contains the service-role key's value.
// Usage: node scripts/check-no-secret.mjs [dir=dist]. No-op when the key is unset.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { loadEnv } from 'vite'

const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? loadEnv('e2e', process.cwd(), '').SUPABASE_SERVICE_ROLE_KEY
const dir = process.argv[2] ?? 'dist'
if (!key) process.exit(0)

const files = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]))
const leaks = files(dir).filter((f) => readFileSync(f, 'utf8').includes(key))
if (leaks.length) {
  console.error(`Service-role key found in the build: ${leaks.join(', ')}`)
  process.exit(1)
}
