// One-off: render public/favicon.svg into the PWA icons (output is committed).
// Run: node scripts/make-icons.mjs
import { readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8')
// Ball only, cropped to the ball, for the maskable icon.
const ball = svg.replace(/<rect[^>]*\/>/, '').replace('viewBox="0 0 64 64"', 'viewBox="14 14 36 36"')
// Square corners for iOS, which rounds the icon itself.
const square = svg.replace(' rx="14"', '')

const icons = [
  // [file, size, html]
  ['icon-192.png', 192, svg],
  ['icon-512.png', 512, svg],
  ['apple-touch-icon.png', 180, square],
  // Maskable: full-bleed background, ball inside the 80% safe zone.
  ['icon-512-maskable.png', 512, `<div style="width:100%;height:100%;background:#111311;display:grid;place-items:center">
     <div style="width:66%;height:66%">${ball}</div></div>`],
]

const browser = await chromium.launch()
for (const [file, size, body] of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>html,body{margin:0;width:100%;height:100%;background:transparent}svg{width:100%;height:100%;display:block}</style>${body}`)
  await page.screenshot({ path: `public/icons/${file}`, omitBackground: true })
  await page.close()
}
await browser.close()
console.log('icons written to public/icons/')
