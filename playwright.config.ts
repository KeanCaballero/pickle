import { defineConfig } from '@playwright/test'
import { loadEnv } from 'vite'

// .env.e2e.local: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY (bundled, public)
// and SUPABASE_SERVICE_ROLE_KEY (Node side only — read by tests/e2e/support).
Object.assign(process.env, loadEnv('e2e', process.cwd(), ''))

const PORT = 4173

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, viewport: { width: 390, height: 844 } },
  projects: [{ name: 'chromium-phone', use: { browserName: 'chromium' } }],
  webServer: {
    command: `npm run build -- --mode e2e && npx vite preview --mode e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
