import { defineConfig } from '@playwright/test'

// Screenshot baselines + axe checks for the M9 screens, on demo data (no backend).
const PORT = 5175
const phone = { viewport: { width: 390, height: 844 } }
const tablet = { viewport: { width: 820, height: 1180 } }
const landscape = { viewport: { width: 844, height: 390 } }

export default defineConfig({
  testDir: 'tests/visual',
  timeout: 120_000,
  workers: 1,
  reporter: [['list']],
  snapshotPathTemplate: 'tests/visual/__screens__/{projectName}/{arg}{ext}',
  // threshold: per-pixel color tolerance (default 0.2 misses a subtle surface change).
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, threshold: 0.02 } },
  use: { baseURL: `http://localhost:${PORT}`, browserName: 'chromium', reducedMotion: 'reduce' },
  projects: [
    { name: 'phone-dark', use: { ...phone, colorScheme: 'dark' } },
    { name: 'phone-light', use: { ...phone, colorScheme: 'light' } },
    { name: 'tablet-dark', use: { ...tablet, colorScheme: 'dark' } },
    { name: 'tablet-light', use: { ...tablet, colorScheme: 'light' } },
    // The score screen only: a phone on its side.
    { name: 'landscape-dark', grep: /score:/, use: { ...landscape, colorScheme: 'dark' } },
    { name: 'landscape-light', grep: /score:/, use: { ...landscape, colorScheme: 'light' } },
  ],
  webServer: {
    command: `npx vite --mode demo --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
})
