import { defineConfig } from '@playwright/test'
import { loadEnv } from 'vite'

// .env.e2e.local: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY (bundled, public)
// and SUPABASE_SERVICE_ROLE_KEY (Node side only — read by tests/e2e/support).
Object.assign(process.env, loadEnv('e2e', process.cwd(), ''))

// The Edge Functions only answer origins in their ALLOWED_ORIGINS secret, which lists
// http://localhost:5173 — so the test server uses that port (stop `npm run dev` first).
// Set E2E_PORT to use another allowed origin.
const PORT = Number(process.env.E2E_PORT ?? 5173)

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 390, height: 844 }, actionTimeout: 15_000 },
  projects: [{ name: 'chromium-phone', use: { browserName: 'chromium' } }],
  webServer: {
    command: `npm run build:e2e && npx vite preview --mode e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
