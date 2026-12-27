/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// The API (ZDUNO_server_admin) listens on 3300; the dev server proxies /api to it,
// so the browser talks to one origin, exactly as behind nginx in production.
const api = process.env.ZDUNO_API ?? 'http://127.0.0.1:3300';

/**
 * Preloads the Latin Rubik file, the one every page needs first: the browser
 * finds it only after the CSS otherwise, and the text flashes in the fallback font.
 */
function preloadLatinFont(): Plugin {
  let base = '/';
  return {
    name: 'zduno-preload-latin-font',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, context) {
        const file = Object.keys(context.bundle ?? {}).find((name) =>
          /rubik-latin-wght-normal[^/]*\.woff2$/.test(name),
        );
        if (!file) return [];
        return [
          {
            tag: 'link',
            attrs: {
              rel: 'preload',
              href: `${base}${file}`,
              as: 'font',
              type: 'font/woff2',
              crossorigin: '',
            },
            injectTo: 'head',
          },
        ];
      },
    },
  };
}

/** Where GitHub Pages serves the demo. */
const DEMO_URL = new URL('https://kalashnikovkv.github.io/ZDUNO_server_client/');

/**
 * The demo for GitHub Pages (`--mode demo`): starts from demo/main.tsx, which answers the panel's
 * requests in the page. Pages sends no headers of ours, so the CSP goes into the document; and it
 * knows no routes, so its 404 page is the panel itself.
 */
function demoSite(): Plugin {
  return {
    name: 'zduno-demo-site',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, { server }) => ({
        html: html
          .replace('/src/main.tsx', '/demo/main.tsx')
          .replaceAll('content="/og-image.png"', `content="${DEMO_URL.href}og-image.png"`),
        tags: server
          ? []
          : [
              {
                tag: 'meta',
                attrs: {
                  'http-equiv': 'Content-Security-Policy',
                  // As in nginx/security-headers.conf, except that the demo has nowhere to connect to.
                  content:
                    "default-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
                },
                injectTo: 'head-prepend',
              },
            ],
      }),
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const index = bundle['index.html'];
        if (index?.type === 'asset')
          this.emitFile({ type: 'asset', fileName: '404.html', source: index.source });
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? DEMO_URL.pathname : '/',
  plugins: [react(), tailwindcss(), preloadLatinFont(), mode === 'demo' && demoSite()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: { '/api': { target: api, changeOrigin: false } },
  },
  preview: {
    port: 4174,
    proxy: { '/api': { target: api, changeOrigin: false } },
  },
  build: {
    // Maps for local debugging, without a sourceMappingURL in the bundle; the Docker image
    // drops them, so production does not serve the whole source.
    sourcemap: mode === 'demo' ? false : 'hidden',
    outDir: mode === 'demo' ? 'dist-demo' : 'dist',
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['test/setup.ts'],
    include: ['test/**/*.test.{ts,tsx}'],
    css: false,
    // The editor tests type a lot; on a busy machine they need more than the default 5 s.
    testTimeout: 20_000,
  },
}));
