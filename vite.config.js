import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The backend the dev server talks to. For a backend on your own machine use 'http://127.0.0.1:5000'.
const BACKEND = 'https://roombnb.178-105-39-181.sslip.io'

// The live backend marks its login cookie "Secure" (https only). The dev site is http://localhost,
// where some browsers (Safari) refuse such a cookie, so the flag is removed on the way through.
// When the backend is set up for a frontend on another site it also sends "SameSite=None", which
// browsers only accept together with "Secure", so that becomes "Lax" (fine here: one origin).
function allowCookieOnHttp(proxy) {
  proxy.on('proxyRes', (response) => {
    const cookies = response.headers['set-cookie']
    if (cookies) {
      response.headers['set-cookie'] = cookies.map((cookie) =>
        cookie.replace(/;\s*Secure/i, '').replace(/SameSite=None/i, 'SameSite=Lax'),
      )
    }
  })
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // In development the browser only talks to this dev server, which passes these paths on to
    // the backend. Everything is then one origin, so the httpOnly login cookie works without CORS.
    //   /api      the API
    //   /uploads  public images (profile and space photos)
    proxy: {
      '/api': { target: BACKEND, changeOrigin: true, configure: allowCookieOnHttp },
      '/uploads': { target: BACKEND, changeOrigin: true },
      // The live connection. The backend only accepts sites it knows, and http://localhost:5173
      // isn't one ("Origin not allowed"), so the dev server sends the backend's own address instead.
      '/socket.io': { target: BACKEND, changeOrigin: true, ws: true, headers: { origin: BACKEND } },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/tests/setupTests.js',
    // Coverage slows the long page tests down past the default 5 s, so they failed now and then.
    testTimeout: 15000,
    // npm run test:coverage (Phase 4.D): the app's own code only, not the tests or the temporary mocks
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/tests/**', 'src/utils/mock/**', 'src/main.jsx'],
      reporter: ['text-summary', 'text', 'html'],
    },
  },
})
