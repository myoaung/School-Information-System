import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Shared with playwright.config.js (use.storageState).
export const storageStatePath = path.join(os.tmpdir(), 'schoolhub-e2e-storage-state.json');

/**
 * Playwright global setup.
 *
 * Forces the app locale to English for every E2E run by pre-seeding
 * localStorage BEFORE any page script runs. client/src/context/LanguageContext.jsx
 * reads localStorage 'locale' (default 'mm') — we must not change that default,
 * so the fix lives here instead.
 *
 * Origin follows BASE_URL (Preview/production) or the local dev server.
 */
export default async function globalSetup() {
  const base = process.env.BASE_URL || 'http://localhost:5173';
  const origin = new URL(base).origin;

  fs.writeFileSync(
    storageStatePath,
    JSON.stringify({
      cookies: [],
      origins: [
        {
          origin,
          localStorage: [{ name: 'locale', value: 'en' }],
        },
      ],
    })
  );
}
