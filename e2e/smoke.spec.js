import { test as base, expect } from '@playwright/test';

/**
 * Guarded smoke test.
 *
 * Every test in this file fails if the page:
 *  - emitted any console.error, or
 *  - threw an uncaught page error, or
 *  - received any non-2xx response under /api/, or
 *  - shows visible "Failed to load ..." text.
 *
 * Runs against BASE_URL when set (deployed Preview/production) — see
 * playwright.config.js. A local webServer run does NOT exercise the Vercel
 * boot guard.
 */
const test = base.extend({
  page: async ({ page }, use) => {
    const problems = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
    page.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 400) {
        problems.push(`api ${res.status()}: ${res.url()}`);
      }
    });

    await use(page);

    const failedText = await page.getByText(/Failed to load/i).count();
    if (failedText > 0) {
      problems.push(`visible "Failed to load" text x${failedText}`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  },
});

test.describe('Smoke Tests', () => {
  test('homepage loads successfully', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/SchoolHub|School Information/i);
  });

  test('homepage shows SchoolHub branding', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: /SchoolHub/i }).first()).toBeVisible();
  });

  test('navigation links are visible', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: /Announcements/i }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Classes/i }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Curriculum/i }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Contact/i }).first()).toBeVisible();
  });

  test('can navigate to login page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /Login/i }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText('Sign in to your account')).toBeVisible();
  });

  test('can navigate to announcements page', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('link', { name: /Announcements/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/announcements/);
  });
});
