import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

const envDir = fileURLToPath(new URL('../../', import.meta.url))
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, 'API_')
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
