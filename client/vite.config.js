// vite.config.js — dev server settings
// Owner: Whole team (shared)
//
// The proxy sends every request starting with /api to the Express server,
// so the front end can just call '/api/...' with no CORS problems.
// Tailwind runs as a Vite plugin, and "@/" means "src/" in imports
// (shadcn components import "@/components/ui/button", "@/lib/utils").

import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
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
