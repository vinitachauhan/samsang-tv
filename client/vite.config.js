import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      // In development, /api calls go to the Express server
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:5000', changeOrigin: true },
      '/media': { target: 'http://localhost:5000', changeOrigin: true },
    },
  },
  build: {
    target: 'es2020',
    // hls.js (~600 kB) is lazy-loaded only on the player pages
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks: they keep their hash (and the browser cache) across app releases
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
          if (/[\\/]node_modules[\\/](react-router|react-router-dom|@remix-run|turbo-stream|cookie|set-cookie-parser)[\\/]/.test(id)) return 'router';
          if (/[\\/]node_modules[\\/](axios|form-data|proxy-from-env)[\\/]/.test(id)) return 'http';
          if (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id)) return 'icons';
          return undefined;
        },
      },
    },
  },
});
