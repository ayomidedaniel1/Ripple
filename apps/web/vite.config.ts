import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

const envDir = fileURLToPath(new URL('../../', import.meta.url))
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, 'API_')
  if (process.env.VERCEL === '1' && mode === 'production') {
    const origin = process.env.VITE_API_ORIGIN
    if (!origin || !origin.startsWith('https://') || new URL(origin).origin !== origin) {
      throw new Error('Set VITE_API_ORIGIN to the HTTPS API origin without a trailing slash or path.')
    }
  }
  return {
    envDir,
    plugins: [react(), tailwind()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': { target: 'http://127.0.0.1:' + (env.API_PORT || '8080'), changeOrigin: true } },
    },
    test: { environment: 'jsdom', exclude: ['e2e/**', 'node_modules/**'] },
  }
})
