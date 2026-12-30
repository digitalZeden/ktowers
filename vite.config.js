import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The SPA is served from the SAME ORIGIN as the API in production, so there is
// no CORS configuration anywhere and no cross-origin credential handling to get
// wrong. In development Vite proxies /api to the backend, which keeps the
// client code identical in both: it always calls a relative /api/v1/... path.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8099',
        changeOrigin: true,
      },
    },
  },
  build: { outDir: 'dist', sourcemap: false },
})
