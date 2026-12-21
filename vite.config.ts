import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages melayani di subpath (/S-pocket/); hosting lain cukup memakai '/'.
const base = process.env.VITE_BASE ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // 'prompt': versi baru tidak memuat ulang sendiri di tengah pengisian transaksi; pengguna yang memilih.
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'S-pocket',
        short_name: 'S-pocket',
        description: 'Aplikasi keuangan pribadi yang sederhana dan rapi.',
        lang: 'id',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#FFF9F3',
        theme_color: '#8D4654',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/\/(privasi|ketentuan)(\.html)?$/],
        // Mesin OCR (~13 MB) tidak ikut diunduh saat pemasangan; baru di-cache ketika Scan Struk dipakai pertama kali.
        globIgnores: ['ocr/**'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // Hanya berkas aplikasi sendiri yang di-cache. Google/Drive tidak pernah disentuh service worker.
        runtimeCaching: [
          {
            urlPattern: ({ url }: { url: URL }) => url.pathname.startsWith(`${base}ocr/`),
            handler: 'CacheFirst',
            options: { cacheName: 'ocr-v1', expiration: { maxEntries: 12 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts', 'license-server/src/**/*.test.ts'] },
})
