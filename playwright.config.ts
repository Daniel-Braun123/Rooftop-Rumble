import { defineConfig } from '@playwright/test'
const testURL = 'http://127.0.0.1:5195'
export default defineConfig({
  testDir: './tests',
  outputDir: 'artifacts/spieltest-3/playwright',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 95000,
  use: {
    baseURL: testURL,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      args: [
        '--enable-unsafe-swiftshader',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
      ],
    },
    screenshot: 'only-on-failure',
  },
  webServer: {
    // The existing control scenarios rely on the original spawn and hazard positions.
    command: 'node --experimental-strip-types --import ./tests/browser-server.mjs server.ts',
    url: testURL,
    env: { PORT: '5195' },
  },
})
