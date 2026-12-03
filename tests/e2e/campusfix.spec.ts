import { test, expect } from '@playwright/test';

test.describe('CampusFix Public Pages, Auth Forms & Route Guards', () => {
  test('landing page renders CampusFix editorial layout with zero console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Make room/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Student sign in/i }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Administrator sign in/i }).first()).toBeVisible();
    const closingCta = page.locator('section').filter({
      has: page.getByRole('heading', { name: /See something that needs attention/i }),
    });
    await expect(closingCta.getByRole('link', { name: /Administrator sign in/i })).toHaveAttribute('href', '/admin/login');
    await expect(closingCta.getByRole('link', { name: /Register your organisation/i })).toHaveAttribute('href', '/register-organisation');
    await expect(page.getByRole('heading', { name: /Student Portal/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Administrator Portal/i })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('organisation application validation identifies invalid fields', async ({ page }) => {
    await page.goto('/register-organisation');
    await page.locator('#name').fill('Example Campus');
    await page.locator('#slug').fill('Example Campus');
    await page.locator('#organisationType').fill('University');
    await page.locator('#applicantEmail').fill('contact@example.edu');
    await page.locator('#administratorEmail').fill('admin@example.edu');
    await page.locator('#contactName').fill('Campus Contact');
    await page.locator('#administratorName').fill('Campus Administrator');
    await page.getByRole('button', { name: 'Submit application' }).click();

    await expect(page.getByRole('status')).toHaveText('Please correct the highlighted fields.');
    await expect(page.locator('#slug-error')).toHaveText('Use lowercase letters, numbers, and single hyphens only.');
  });

  test('student and administrator portals render cleanly and remain responsive', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/student/login');
    await expect(page.getByRole('heading', { name: /Sign in to CampusFix/i })).toBeVisible();
    await expect(page.locator('#email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();

    await page.goto('/student/register');
    await expect(page.getByRole('heading', { name: /Student Registration/i })).toBeVisible();
    await expect(page.locator('#fullName')).toBeVisible();
    await expect(page.locator('#email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
    await expect(page.locator('#confirmPassword')).toBeVisible();

    await page.goto('/admin/login');
    await expect(page.getByRole('heading', { name: /Administrator sign in/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Go to the student portal/i })).toBeVisible();
    const emailColors = await page.locator('#email').evaluate((element) => {
      const style = window.getComputedStyle(element);
      return { color: style.color, backgroundColor: style.backgroundColor };
    });
    expect(emailColors.color).not.toBe(emailColors.backgroundColor);
  });

  test('unauthenticated requests redirect to the appropriate portal login', async ({ page }) => {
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
      await expect(page).toHaveURL(/\/(student\/login|admin\/login)/);
      if (protectedPath.startsWith('/admin')) {
        await expect(page).toHaveURL(/\/admin\/login/);
      } else {
        await expect(page).toHaveURL(/\/student\/login/);
      }

      await page.goto('/admin/register');
      await expect(page.getByRole('heading', { name: /Accept your invitation/i })).toBeVisible();
      await expect(
        page.locator('div[role="alert"]').filter({ hasText: /invitation is invalid/i })
      ).toBeVisible();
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

    const inviteResponse = await request.post('/api/admin/provision', {
      data: { fullName: 'Unauthorized User', email: 'unauthorized@example.com' },
    });
    expect(inviteResponse.status()).toBe(410);
  });
});
