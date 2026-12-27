/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { de } from './src/ui/i18n/de.ts'

/**
 * The base path the app is served under: `/` locally, `/<repository>/` on GitHub Pages (the
 * deploy workflow sets BASE_PATH from the repository's name).
 */
const base = process.env.BASE_PATH ?? '/'

/** Fills the app's name and description from the German strings into index.html. */
function htmlStrings(): Plugin {
  return {
    name: 'html-strings',
    transformIndexHtml: (html) =>
      html.replaceAll('%APP_NAME%', de.app.name).replaceAll('%APP_DESCRIPTION%', de.app.description),
  }
}

export default defineConfig({
  base,
  plugins: [
    react(),
    htmlStrings(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: de.app.name,
        short_name: de.app.shortName,
        description: de.app.description,
        lang: 'de',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#f4f7ff',
        theme_color: '#4f5bd5',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The app shell: every built file, so the app opens offline.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
