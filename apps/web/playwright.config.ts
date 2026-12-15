import { browserChannel } from './e2e/environment'
import { defineConfig } from '@playwright/test'

const port = process.env.E2E_PORT ?? '5173'
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 20_000 },
  workers: 1,
  use: { baseURL: 'http://localhost:' + port, channel: browserChannel(process.platform, process.env.E2E_BROWSER), viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure' },
  webServer: { command: 'pnpm dev --port ' + port, url: 'http://localhost:' + port, reuseExistingServer: true },
})
