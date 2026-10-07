// vite.config.js — dev server and build settings
// Owner: Whole team (shared)
//
// - The proxy sends every request starting with /api to the Express server,
//   so the front end can just call '/api/...' with no CORS problems.
// - Tailwind runs as a Vite plugin (only for the shadcn components in components/ui).
// - "@/" means "src/" in imports ("@/components/ui/...", "@/lib/utils").
// - The production build gets a Content-Security-Policy: scripts only from our
//   own site, no plugins, no framing tricks via <base>. It is left out of
//   `npm run dev` because Vite's hot reload needs inline scripts.

import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function contentSecurityPolicy() {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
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
