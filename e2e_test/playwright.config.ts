import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const baseURL = process.env['PLAYWRIGHT_BASE_URL'] || 'http://localhost:4173';

export default defineConfig({
  testDir: './web',
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: 1,
  // HTML report goes to playwright-report/html so the reporter only clears that
  // subfolder, leaving playwright-report/evidence-snapshots/ intact.
  reporter: [['html', { outputFolder: path.join(process.cwd(), 'playwright-report', 'html'), open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npm run start',
    url: `${baseURL}/api/state`,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
