import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The SPA talks to the API server through the dev proxy; in production the
// built assets are served behind the same origin as /api. The API port
// defaults to 3000 (the server's own PORT default, see hodor.config.ts) but
// can be overridden — devproxy (~/work/hodor-dev-proxy) writes API_PORT so
// the client always proxies to whatever port the server actually landed on.
const apiTarget = `http://127.0.0.1:${process.env.API_PORT || '3000'}`;
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true, // listen on IPv4 AND IPv6 — ::1-only left 127.0.0.1 refused
    strictPort: true, // fail, don't silently move — devproxy already
    // resolved this exact port, and Caddy is proxying to it; auto-picking
    // a different one desyncs both with no error, just a dropped request.
    proxy: {
      '/admin': { target: apiTarget, ws: true },
      '/public': { target: apiTarget, ws: true },
    },
  },
  preview: {
    host: true,
    strictPort: true,
    proxy: {
      '/admin': { target: apiTarget, ws: true },
      '/public': { target: apiTarget, ws: true },
    },
  },
});
