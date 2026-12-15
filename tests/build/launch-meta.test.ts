import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const dist = resolve(import.meta.dirname, '../../dist')

describe('production launch metadata (M17C)', () => {
  it('includes absolute OG/Twitter metadata and canonical URL in dist/index.html', () => {
    const html = readFileSync(resolve(dist, 'index.html'), 'utf8')
    expect(html).toContain('rel="canonical" href="https://pickle-hq.vercel.app/"')
    expect(html).toContain('property="og:url" content="https://pickle-hq.vercel.app/"')
    expect(html).toContain('property="og:image" content="https://pickle-hq.vercel.app/icons/icon-512.png"')
    expect(html).toContain('name="twitter:image" content="https://pickle-hq.vercel.app/icons/icon-512.png"')
  })

  it('ships robots.txt in dist/', () => {
    expect(existsSync(resolve(dist, 'robots.txt'))).toBe(true)
  })
})
