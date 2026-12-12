import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function resolveSiteUrl(command: 'build' | 'serve'): string {
  const raw = (process.env.VITE_SITE_URL || '').trim().replace(/\/+$/, '');
  const strict = process.env.STRICT_SITE_URL === 'true' || process.env.STRICT_SITE_URL === '1';

  if (command === 'serve') {
    if (raw && /^https?:\/\//i.test(raw) && !/YOUR-DOMAIN|ais-(pre|dev)|\.run\.app/i.test(raw)) {
      return raw;
    }
    return 'http://localhost:3000';
  }

  const isInvalidValue =
    !raw ||
    !/^https:\/\//i.test(raw) ||
    /YOUR-DOMAIN|ais-(pre|dev)|\.run\.app/i.test(raw);

  if (isInvalidValue) {
    if (!strict) {
      return 'https://midhulafarmhut.com';
    }
    throw new Error(
      '[Midhula Farm Hut] Production build aborted (STRICT_SITE_URL=true): VITE_SITE_URL must be set to your real HTTPS domain (for example: VITE_SITE_URL="https://midhulafarmhut.com").',
    );
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.hostname.includes(' ')) {
      throw new Error('Invalid hostname');
    }
  } catch {
    if (!strict) return 'https://midhulafarmhut.com';
    throw new Error(
      `[Midhula Farm Hut] Production build aborted: VITE_SITE_URL ("${raw}") is not a valid HTTPS URL.`,
    );
  }

  return raw;
}

function siteUrlReplacePlugin(command: 'build' | 'serve'): Plugin {
  const siteUrl = resolveSiteUrl(command);
  let outDir = 'dist';

  return {
    name: 'mfh-site-url-replace',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    transformIndexHtml(html) {
      return html.replace(/%VITE_SITE_URL%|__SITE_URL__/g, siteUrl);
    },
    closeBundle() {
      const outPath = path.resolve(import.meta.dirname, outDir);
      const files = ['sitemap.xml', 'robots.txt'];
      for (const file of files) {
        const target = path.resolve(outPath, file);
        if (fs.existsSync(target)) {
          const content = fs.readFileSync(target, 'utf8');
          fs.writeFileSync(target, content.replace(/__SITE_URL__|%VITE_SITE_URL%/g, siteUrl), 'utf8');
        }
      }

      // Inject <link rel="modulepreload"> for the BettaHero WebGL chunk so it fetches in parallel with main.tsx
      const builtIndex = path.resolve(outPath, 'index.html');
      if (fs.existsSync(builtIndex)) {
        let indexHtml = fs.readFileSync(builtIndex, 'utf8');
        const assetsDir = path.resolve(outPath, 'assets');
        if (fs.existsSync(assetsDir)) {
          const bettaChunk = fs
            .readdirSync(assetsDir)
            .find((f) => /^BettaHero-.*\.js$/i.test(f));
          if (bettaChunk) {
            const preloadTag = `    <link rel="modulepreload" crossorigin href="/assets/${bettaChunk}" />`;
            if (!indexHtml.includes(bettaChunk)) {
              indexHtml = indexHtml.replace(/<\/head>/i, `${preloadTag}\n  </head>`);
              fs.writeFileSync(builtIndex, indexHtml, 'utf8');
            }
          }
        }
      }
    },
  };
}

export default defineConfig(({ command }) => ({
  plugins: [
    siteUrlReplacePlugin(command),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: [
        'apple-touch-icon.png',
        'assets/logo.png',
        'intro-loader.js',
        'offline.html',
        'robots.txt',
        'sitemap.xml',
      ],
      manifest: {
        id: '/',
        name: 'Midhula Farm Hut',
        short_name: 'MidhulaFarm',
        description:
          'Ornamental fish and aquatic livestock farm in Nooluvally, Thrissur, Kerala. Orders confirmed via WhatsApp.',
        theme_color: '#0C0C0D',
        background_color: '#0C0C0D',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        cacheId: 'mfh-v6',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: '/index.html',
        // Never intercept or cache /admin or Firebase reserved paths
        navigateFallbackDenylist: [/^\/admin/, /^\/__/],
        maximumFileSizeToCacheInBytes: 1.5 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,svg,woff2}'],
        globIgnores: [
          '**/assets/images/**',
          '**/assets/reviews/**',
          '**/assets/instagram/**',
          '**/assets/AdminPage-*.js',
          '**/assets/*firebase-admin*.js',
          '**/assets/*firebase*.js',
          '**/assets/*auth*.js',
          '**/assets/*storage*.js',
          '**/assets/*app-check*.js',
          '**/fonts/*malayalam*.woff2',
        ],
        runtimeCaching: [
          // Never cache /admin, Firestore API, or Cloud Functions responses
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/admin') ||
              url.hostname.endsWith('firestore.googleapis.com') ||
              url.hostname.endsWith('cloudfunctions.net') ||
              url.hostname.endsWith('identitytoolkit.googleapis.com') ||
              url.hostname.endsWith('securetoken.googleapis.com'),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url }) =>
              url.origin === self.location.origin &&
              /\/fonts\/.+\.woff2$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'mfh-fonts-cache-v4',
              expiration: { maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) =>
              url.origin === self.location.origin &&
              /\.(?:webp|png|jpg|jpeg|svg)$/i.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'farm-images-cache-v4',
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 14 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  build: {
    sourcemap: false,
    minify: 'oxc',
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        minify: {
          compress: {
            // Keep console.error intact for ErrorBoundary reporting; ESLint blocks console.log/warn/info.
            dropConsole: false,
            dropDebugger: true,
          },
        },
        codeSplitting: {
          groups: [
            {
              name: 'vendor-firebase-core',
              priority: 40,
              minSize: 0,
              test: /node_modules[\\/](?:firebase[\\/](?:app|app-check)|@firebase[\\/](?:app|app-check|util|component|logger)|idb|tslib)[\\/]/,
            },
            {
              name: 'vendor-firebase-lite',
              priority: 30,
              minSize: 0,
              test: /node_modules[\\/](?:firebase[\\/]firestore[\\/]lite|@firebase[\\/]firestore[\\/]dist[\\/]lite|@firebase[\\/]webchannel-wrapper[\\/]dist[\\/]bloom-blob)[\\/]/,
            },
            {
              name: 'vendor-firebase-admin',
              priority: 20,
              test: /node_modules[\\/](?:firebase[\\/](?:firestore|auth|storage)|@firebase[\\/](?:firestore|webchannel-wrapper|auth|storage)|re2js)[\\/]/,
            },
            {
              name: 'vendor-react',
              priority: 35,
              test: /node_modules[\\/](?:react-dom|react|scheduler)[\\/]/,
            },
            {
              name: 'vendor-icons',
              priority: 25,
              test: /node_modules[\\/]lucide-react[\\/]/,
            },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
  },
}));
