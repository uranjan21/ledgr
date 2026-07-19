import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig(({ command }) => {
  // api/client.ts falls back to '/api' when VITE_API_URL is unset. That works in
  // dev via the proxy below, but on a static host (Vercel) the catch-all SPA
  // rewrite means '/api/*' resolves to index.html — every API call silently
  // returns the app's own HTML instead of data. Fail the build instead.
  if (command === 'build' && !process.env.VITE_API_URL) {
    throw new Error(
      'VITE_API_URL is not set. A production build without it ships an app whose ' +
      'API calls resolve to index.html. Set VITE_API_URL to the backend origin ' +
      '(e.g. https://api.ledgr.in/api) in your host\'s environment variables.'
    );
  }

  return {
  plugins: [react()],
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
