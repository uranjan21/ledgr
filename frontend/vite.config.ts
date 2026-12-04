import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

/**
 * Inject a Content-Security-Policy `<meta>` tag at build time.
 *
 * The policy has to name the API origin in `connect-src`, and that origin is
 * only known from `VITE_API_URL` at build time — it differs per environment
 * (a Render URL, a custom domain, a preview deploy). It used to be hard-coded
 * as `https://api.ledgr.in` in vercel.json, so any deploy pointing anywhere
 * else had every API call blocked by the browser with no server-side error.
 *
 * `frame-ancestors` is ignored in a meta-tag CSP; the `X-Frame-Options: DENY`
 * header in vercel.json / the Caddyfile covers that case instead.
 */
function cspPlugin(apiUrl: string): Plugin {
  return {
    name: 'ledgr-csp',
    apply: 'build',
    transformIndexHtml(html) {
      // Same-origin deployments ('/api' behind a reverse proxy) need no extra host.
      const apiOrigin = apiUrl.startsWith('http') ? new URL(apiUrl).origin : '';
      const connectSrc = ["'self'", apiOrigin].filter(Boolean).join(' ');

      const policy = [
        "default-src 'self'",
        "script-src 'self'",
        // styled-components injects <style> tags at runtime.
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        // api.qrserver.com renders the UPI QR code on invoice receipts.
        "img-src 'self' data: blob: https://api.qrserver.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        `connect-src ${connectSrc}`,
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
      ].join('; ');

      return {
        html,
        tags: [{
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend',
        }],
      };
    },
  };
}

export default defineConfig(({ command }) => {
  const apiUrl = process.env.VITE_API_URL ?? '';

  // api/client.ts falls back to '/api' when VITE_API_URL is unset. That works in
  // dev via the proxy below, but on a static host (Vercel) the catch-all SPA
  // rewrite means '/api/*' resolves to index.html — every API call silently
  // returns the app's own HTML instead of data. Fail the build instead.
  if (command === 'build' && !apiUrl) {
    throw new Error(
      'VITE_API_URL is not set. A production build without it ships an app whose ' +
      'API calls resolve to index.html. Set VITE_API_URL to the backend origin ' +
      "(e.g. https://ledgr-api.onrender.com/api) in your host's environment variables."
    );
  }

  return {
  plugins: [react(), cspPlugin(apiUrl)],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Split big, stable dependencies into their own chunks so they stay
        // cached across app-code deploys (better repeat-visit performance).
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return;
          if (id.includes('recharts') || id.includes('/d3-') || id.includes('victory')) return 'charts';
          if (id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler') || id.includes('react-router')) return 'react-vendor';
          if (id.includes('@tanstack')) return 'query';
          if (id.includes('styled-components') || id.includes('stylis')) return 'styled';
          return 'vendor';
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  }
})
