import { createHash } from 'node:crypto'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }
import operator from './src/site/operator.json' with { type: 'json' }

/** The only servers the app may talk to. A new provider in src/lib/ai.ts needs its host here. */
const HOSTS = ['https://*.openfoodfacts.org', 'https://generativelanguage.googleapis.com', 'https://openrouter.ai', 'https://api.mistral.ai']

/**
 * A Content-Security-Policy in every built page: only the site's own scripts run, and
 * data can go nowhere but to HOSTS, even if foreign code ever got in. GitHub Pages sends
 * no headers of our choice, so it is a meta tag. Inline scripts are allowed by their hash.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
        const policy = [
          "default-src 'self'",
          `script-src 'self' 'wasm-unsafe-eval' ${inline.join(' ')}`,
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "media-src 'self' blob:",
          `connect-src 'self' ${HOSTS.join(' ')}`,
          "object-src 'none'",
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; ')
        return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
      },
    },
  }
}

/** Puts src/site/operator.json into the legal pages; what is missing stays visible as a gap. */
function operatorDetails(): Plugin {
  const text = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const { name, place, email } = operator
  const values: Record<string, string> = {
    name: text(name) || '[Name fehlt]',
    place: text(place) || '[Wohnort fehlt]',
    email: email ? `<a href="mailto:${text(email)}">${text(email)}</a>` : '[E-Mail fehlt]',
  }
  return { name: 'operator-details', transformIndexHtml: (html) => html.replace(/\{\{(\w+)\}\}/g, (all, key: string) => values[key] ?? all) }
}

export default defineConfig({
  base: '/fittrack/', // must equal the GitHub repository name
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    // the app, and the website that presents it
    rolldownOptions: { input: ['index.html', 'start/index.html', 'start/impressum/index.html', 'start/datenschutz/index.html'] },
  },
  plugins: [
    react(),
    tailwindcss(),
    operatorDetails(),
    contentSecurityPolicy(),
    VitePWA({
      registerType: 'autoUpdate',
      // our own service worker, because it loads updates faster than the ready-made one
      strategies: 'injectManifest',
      srcDir: 'src/sw',
      filename: 'sw.ts',
      manifest: {
        name: 'Balance',
        short_name: 'Balance',
        description: 'Ein privates Logbuch für Essen, Training und Gewicht. Deine Daten bleiben auf deinem Gerät.',
        lang: 'de',
        display: 'standalone', // standalone keeps the Home Screen exemption from Safari's 7-day data removal
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        background_color: '#0b0b0c',
        theme_color: '#0b0b0c',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // shown in Android's install dialog
        screenshots: ['heute', 'essen', 'fortschritt'].map((n) => ({ src: `site/${n}-light.webp`, sizes: '786x1600', type: 'image/webp', form_factor: 'narrow' as const })),
      },
      injectManifest: {
        // also cache the exercise pictures (.webp), the athlete (.bin), the barcode decoder (.wasm) and the food list (.json)
        globPatterns: ['**/*.{js,css,html,svg,png,webp,bin,woff2,wasm,json}'],
        // the website itself is for visitors; only its legal pages belong to the installed app
        globIgnores: ['start/index.html', 'site/**'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
})
