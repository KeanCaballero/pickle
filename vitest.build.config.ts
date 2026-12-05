import { defineConfig } from 'vitest/config'

// Checks on the built app (dist/). Run after `npm run build`.
export default defineConfig({
  test: { environment: 'node', include: ['tests/build/**/*.test.ts'] },
})
