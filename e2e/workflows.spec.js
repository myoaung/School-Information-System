import { test, expect } from '@playwright/test';

test.describe('Core Workflows', () => {
  test.beforeEach(async ({ page }) => {
    // Login as admin before each workflow
    await page.goto('/login');
    await page.getByLabel('Email address').fill('admin@school.com');
    await page.getByLabel('Password').fill('password123');
    await page.getByRole('button', { name: /Sign in/i }).click();
    await page.waitForURL('**/dashboard');
  });

  test('admin can create a new class', async ({ page }) => {
    await page.goto('/classes');
    await page.waitForURL('**/classes');

    // Click add class button (ClassesPage renders the label "New Class")
    await page.getByRole('button', { name: /New Class/i }).click();

    // Fill class form
    // Unique name per run: previous runs leave rows behind, and a fixed
    // string eventually matches several cards (strict-mode violation).
    const className = `Test Class E2E ${Date.now()}`;
    await page.getByLabel('Class Name *').fill(className);
    await page.getByLabel('Section').selectOption('A');
    await page.getByRole('button', { name: /^Create$/i }).click();

    // Verify class appears
    await expect(page.getByText(className, { exact: true }).first()).toBeVisible();
  });

  test('admin can view students list', async ({ page }) => {
    await page.goto('/students');
    await page.waitForURL('**/students');

    // Student table should be visible
    await expect(page.getByRole('table')).toBeVisible();
  });

  test('admin can navigate through dashboard cards', async ({ page }) => {
    // Dashboard should show summary cards
    await page.goto('/dashboard');
    await page.waitForURL('**/dashboard');

    // Check for common dashboard elements
    await expect(page.getByText('Students', { exact: true })).toBeVisible();
  });

  test('attendance page loads for admin', async ({ page }) => {
    await page.goto('/attendance');
    await page.waitForURL('**/attendance');

    // Attendance interface should be visible
    await expect(page.getByText(/Attendance/i)).toBeVisible();
  });
});
