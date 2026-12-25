/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// The API (ZDUNO_server_admin) listens on 3300; the dev server proxies /api to it,
// so the browser talks to one origin, exactly as behind nginx in production.
const api = process.env.ZDUNO_API ?? 'http://127.0.0.1:3300';

/**
 * Preloads the Latin IBM Plex Sans file (width axis), the one every page needs first: the browser
 * finds it only after the CSS otherwise, and the text flashes in the fallback font.
 */
function preloadLatinFont(): Plugin {
  return {
    name: 'zduno-preload-latin-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, context) {
        const file = Object.keys(context.bundle ?? {}).find((name) =>
          /ibm-plex-sans-latin-wdth-normal[^/]*\.woff2$/.test(name),
        );
        if (!file) return [];
        return [
          {
            tag: 'link',
            attrs: { rel: 'preload', href: `/${file}`, as: 'font', type: 'font/woff2', crossorigin: '' },
            injectTo: 'head',
          },
        ];
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadLatinFont()],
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
    sourcemap: 'hidden',
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['test/setup.ts'],
    include: ['test/**/*.test.{ts,tsx}'],
    css: false,
    // The editor tests type a lot; on a busy machine they need more than the default 5 s.
    testTimeout: 20_000,
  },
});
