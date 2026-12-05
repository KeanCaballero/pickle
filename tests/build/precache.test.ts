// Runs on dist/ after `npm run build` (npm run test:build).
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const dist = (p: string) => readFileSync(`dist/${p}`, 'utf8')

describe('build output', () => {
  it('landing entry does not contain app pages', () => {
    const entry = dist('index.html').match(/<script type="module"[^>]*src="\/(assets\/[^"]+\.js)"/)![1]!
    expect(dist(entry).includes('Rally won by Team'), 'score page code in the landing entry').toBe(false)
  })

  it('every JS chunk is precached', () => {
    const sw = dist('sw.js')
    const chunks = readdirSync('dist/assets').filter((f) => f.endsWith('.js'))
    expect(chunks.length).toBeGreaterThan(1)
    for (const f of chunks) expect(sw, f).toContain(`assets/${f}`)
  })
})
