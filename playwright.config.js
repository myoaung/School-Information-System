import { defineConfig } from '@playwright/test';
import { storageStatePath } from './e2e/global-setup.js';

// Target a deployed Preview/production URL with BASE_URL so the smoke tests
// run against the real Vercel function:
//   BASE_URL=https://<preview-or-prod>.vercel.app npx playwright test
//
// IMPORTANT: a local webServer run (no BASE_URL) does NOT exercise the Vercel
// boot guard in server/supabase.js — VERCEL=1 is never set locally, so the
// guard never fires there. Only a deployed run covers it.
const remoteBaseURL = process.env.BASE_URL;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'list',
  // Seeds localStorage locale='en' before app scripts run (see e2e/global-setup.js).
  globalSetup: './e2e/global-setup.js',
  use: {
    baseURL: remoteBaseURL || 'http://localhost:5173',
    storageState: storageStatePath,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  // Against a deployed URL no local servers are needed.
  webServer: remoteBaseURL
    ? []
    : [
        {
          command: 'cd server && npm run dev',
          url: 'http://localhost:5000',
          reuseExistingServer: !process.env.CI,
          timeout: 30000,
          // E2E=1 disables the auth/global rate limiters in server/index.js:
          // the suite logs in on every test and would otherwise hit the
          // 20-attempts/15-min auth window. Never set in production.
          env: { ...process.env, E2E: '1' },
        },
        {
          command: 'cd client && npm run dev',
          url: 'http://localhost:5173',
          reuseExistingServer: !process.env.CI,
          timeout: 30000,
        },
      ],
});
