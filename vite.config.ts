import { APP_NAME } from './src/appConfig';
import { defineConfig } from 'vite'
import { createRequire } from 'node:module'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const require = createRequire(import.meta.url)
const coverage = process.env.TENSIA_COVERAGE_DIR
  ? [require('./scripts/coverage/instrument.cjs').coveragePlugin()]
  : []

export default defineConfig({
  plugins: [
    ...coverage,
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'Tensia - Tensión Arterial',
        short_name: APP_NAME,
        description: 'Control de tensión arterial sencillo y privado para adultos mayores',
        theme_color: '#0284c7',
        background_color: '#f8fafc',
        display: 'standalone',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ]
})
