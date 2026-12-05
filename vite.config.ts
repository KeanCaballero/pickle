/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import vercel from './vercel.json' with { type: 'json' }

/** The headers vercel.json sends on every route, so `vite preview` behaves like production. */
function previewHeaders(): Record<string, string> {
  const all = vercel.headers.find((h) => h.source === '/(.*)')!.headers
  return Object.fromEntries(all.map((h) => [h.key, h.value]))
}

export default defineConfig({
  preview: { headers: previewHeaders() },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Never reload by itself: the app shows "New version — Reload" (UpdateBar).
      registerType: 'prompt',
      injectRegister: false,
      devOptions: { enabled: false },
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        navigateFallback: '/index.html',
        // App data lives in Dexie; Supabase requests are never cached.
        runtimeCaching: [],
        // M7 turn alerts: push and notification-click handlers.
        importScripts: ['/push-sw.js'],
      },
      manifest: {
        name: 'PICKLE',
        short_name: 'PICKLE',
        description: 'Score pickleball games, track rankings and rivalries with your groups.',
        display: 'standalone',
        start_url: '/home',
        scope: '/',
        theme_color: '#111311',
        background_color: '#111311',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    // Whole-flow page tests chain several 5s findBy waits; under a parallel run they need more than 5s.
    testTimeout: 15000,
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    alias: {
      'virtual:pwa-register/react': '/tests/stubs/pwa-register-react.ts',
    },
  },
})
