import { test, expect } from '@playwright/test';

test.describe('CampusFix Public Pages, Auth Forms & Route Guards', () => {
  test('landing page renders CampusFix editorial layout with zero console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Make room/i })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: /Log In/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Register$/i })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('login and register pages render cleanly and remain responsive', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Sign in to CampusFix/i })).toBeVisible();
    await expect(page.locator('#email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();

    await page.goto('/register');
    await expect(page.getByRole('heading', { name: /Student Registration/i })).toBeVisible();
    await expect(page.locator('#fullName')).toBeVisible();
    await expect(page.locator('#email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
    await expect(page.locator('#confirmPassword')).toBeVisible();
  });

  test('unauthenticated requests to protected portals redirect to /login', async ({ page }) => {
    for (const protectedPath of [
      '/dashboard',
      '/report',
      '/my-reports',
      '/profile',
      '/admin/dashboard',
      '/admin/issues',
      '/admin/categories',
      '/admin/locations',
      '/admin/users',
    ]) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test('protected API routes deny unauthenticated access with 401', async ({ request }) => {
    for (const endpoint of [
      '/api/issues',
      '/api/categories',
      '/api/locations',
      '/api/notifications',
      '/api/profile',
      '/api/admin/users',
      '/api/admin/duplicates',
    ]) {
      const res = await request.get(endpoint);
      expect(res.status()).toBe(401);
    }
  });
});
