import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The real school web app. Port 1500 so it can run beside the api tester (1400).
//
// Every API call from this app goes to /api/... and the dev server forwards it to the backend
// on 3456 with the /api prefix removed. So /api/auth/sign-in reaches /auth/sign-in, and
// /api/platform/schools reaches /platform/schools. Going through the proxy keeps the auth
// cookie first-party, and the prefix keeps API paths from colliding with the app's own pages
// (the app has a /platform area, and so does the backend).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 1500,
    strictPort: true,
    proxy: {
      '^/api/': {
        target: 'http://localhost:3456',
        changeOrigin: true,
        // Sends X-Forwarded-For, so the backend sees the browser's address and not the proxy's.
        // Without it every browser counts as one computer for the sign-up limit (identity #1).
        xfwd: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
        // The backend scopes the refresh cookie to /auth. Here that path is /api/auth, so the
        // browser has to be told, or it would never send the cookie back on refresh and sign-out.
        cookiePathRewrite: { '/auth': '/api/auth', '/': '/' },
      },
    },
  },
})
