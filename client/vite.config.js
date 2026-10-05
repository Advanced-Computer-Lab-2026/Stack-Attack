// vite.config.js — dev server settings
// Owner: Whole team (shared)
//
// The proxy sends every request starting with /api to the Express server,
// so the front end can just call '/api/...' with no CORS problems.

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
