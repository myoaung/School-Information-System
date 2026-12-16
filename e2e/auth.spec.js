import { test, expect } from '@playwright/test';

test.describe('Authentication', () => {
  test('login page renders email and password fields', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
    await expect(page.getByRole('button', { name: /Sign in/i })).toBeVisible();
  });

  test('can login with admin credentials', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email address').fill('admin@school.com');
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: /Sign in/i }).click();
    await page.waitForURL('**/dashboard');
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(/Welcome.*Admin/i).first()).toBeVisible();
  });

  test('login redirects to dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email address').fill('admin@school.com');
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: /Sign in/i }).click();
    await page.waitForURL('**/dashboard');
    expect(page.url()).toContain('/dashboard');
  });

  test('can logout from dashboard', async ({ page }) => {
    // The user dropdown can extend past the default 720px viewport, leaving
    // "Sign Out" unreachable — use a taller window like a real desktop.
    await page.setViewportSize({ width: 1280, height: 1024 });
    // Login first
    await page.goto('/login');
    await page.getByLabel('Email address').fill('admin@school.com');
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: /Sign in/i }).click();
    await page.waitForURL('**/dashboard');

    // Open user menu and click logout
    await page.getByRole('button', { name: /Admin User/i }).click();
    await page.getByRole('button', { name: /Sign Out|Logout/i }).click();
    // Logout may land on the public home page or bounce to /login — both are
    // valid once the session is gone. The real check is that the token is gone.
    await page.waitForURL((url) => url.pathname === '/' || url.pathname === '/login');
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });

  test('protected routes redirect to login when not authenticated', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForURL('**/login');
    await expect(page).toHaveURL(/\/login/);
  });
});
