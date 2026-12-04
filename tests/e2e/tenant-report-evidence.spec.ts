import { insertCategoryFixtures } from './helpers/disposable-db';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

const localUrl = process.env.LOCAL_TEST_SUPABASE_URL;
const localServiceKey = process.env.LOCAL_TEST_SERVICE_ROLE_KEY;
test.skip(localUrl !== 'http://127.0.0.1:60321' || !localServiceKey, 'Requires the disposable local evidence project.');

test('student photo, administrator assignment and resolution, and student notification stay tenant-scoped', async ({ page, browser }) => {
  test.setTimeout(120000);
  if (localUrl !== 'http://127.0.0.1:60321' || !localServiceKey) throw new Error('Unexpected local target.');
  const db = execFileSync('docker', ['port', 'supabase_db_CampusFixStabInventory', '5432/tcp'], { encoding: 'utf8' });
  const gateway = execFileSync('docker', ['port', 'supabase_kong_CampusFixStabInventory', '8000/tcp'], { encoding: 'utf8' });
  if (!/(?:^|:)60322(?:\s|$)/m.test(db) || !/(?:^|:)60321(?:\s|$)/m.test(gateway)) throw new Error('Unexpected local container port.');
  const service = createClient(localUrl, localServiceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const suffix = randomUUID(), orgA = randomUUID(), orgB = randomUUID(), password = `Local-${randomUUID()}!`;
  const studentEmail = `evidence-student-${suffix}@example.test`, adminEmail = `evidence-admin-${suffix}@example.test`, foreignEmail = `evidence-foreign-${suffix}@example.test`;
  const [student, admin, foreign] = await Promise.all([studentEmail, adminEmail, foreignEmail].map(email => service.auth.admin.createUser({ email, password, email_confirm: true })));
  expect(student.error).toBeNull(); expect(admin.error).toBeNull(); expect(foreign.error).toBeNull();
  const slugA = `evidence-a-${suffix}`, slugB = `evidence-b-${suffix}`;
  expect((await service.from('organisations').insert([
    { id: orgA, name: 'Evidence Campus', slug: slugA, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString() },
    { id: orgB, name: 'Foreign Campus', slug: slugB, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString() },
  ])).error).toBeNull();
  expect((await service.from('organisation_settings').insert([{ organisation_id: orgA, ticket_numbering: { prefix: 'EVD' } }, { organisation_id: orgB, ticket_numbering: {} }])).error).toBeNull();
  insertCategoryFixtures({ organisation_id: orgA, code: 'EVIDENCE', name: 'Evidence category' });
  expect((await service.from('organisation_memberships').insert([
    { organisation_id: orgA, user_id: student.data.user!.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
    { organisation_id: orgA, user_id: admin.data.user!.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
    { organisation_id: orgB, user_id: foreign.data.user!.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
  ])).error).toBeNull();
  const adminContext = await browser.newContext({ baseURL: 'http://localhost:3000' });
  const foreignContext = await browser.newContext({ baseURL: 'http://localhost:3000' });
  try {
    await page.goto('/student/login');
    await page.locator('#email').fill(studentEmail);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto('/report');
    await expect(page.locator('#organisation option', { hasText: 'Evidence Campus' })).toHaveCount(1);
    await Promise.all([page.waitForEvent('load'), page.locator('#organisation').selectOption(slugA)]);
    await expect(page.getByRole('button', { name: 'Evidence category' })).toBeVisible();
    await page.locator('#issue-title').fill('Broken classroom evidence');
    await page.locator('#issue-description').fill('A local fixture documents the damaged light.');
    await page.getByRole('button', { name: 'Continue to Location' }).click();
    await page.locator('#custom-building').fill('Evidence Block');
    await page.locator('#custom-floor').fill('1');
    await page.locator('#custom-room').fill('101');
    await page.getByRole('button', { name: 'Continue to Photos' }).click();
    await page.locator('input[type=file]').setInputFiles({ name: 'evidence.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a7sAAAAASUVORK5CYII=', 'base64') });
    await page.getByRole('button', { name: 'Submit Infrastructure Report' }).click();
    await expect(page.getByRole('heading', { name: 'Report submitted' })).toBeVisible({ timeout: 30000 });
    await expect(page.locator('main').getByRole('alert')).toHaveCount(0);
    const stored = await service.from('issues').select('id,ticket_number,photo_urls,organisation_id').eq('organisation_id', orgA).single();
    expect(stored.error).toBeNull();
    if (!stored.data) throw new Error('Expected the local report fixture.');
    expect(stored.data.photo_urls).toHaveLength(1);
    expect(stored.data.photo_urls[0].startsWith(`organisations/${orgA}/issues/${stored.data.id}/`)).toBe(true);
    expect(stored.data.ticket_number).toMatch(/^EVD-\d{4}-0001$/);
    const id = stored.data.id, object = stored.data.photo_urls[0], ticket = stored.data.ticket_number;
    await page.getByRole('link', { name: 'Track This Ticket' }).click();
    const studentImage = page.getByRole('img', { name: 'Attachment 1', exact: true });
    await expect(studentImage).toBeVisible();
    await expect.poll(() => studentImage.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);

    const adminPage = await adminContext.newPage();
    await adminPage.goto('/admin/login');
    await adminPage.locator('#email').fill(adminEmail);
    await adminPage.locator('#password').fill(password);
    await adminPage.getByRole('button', { name: 'Sign In' }).click();
    await expect(adminPage).toHaveURL(/\/admin\/dashboard(?:\?.*)?$/);
    await adminPage.goto(`/admin/issues/${id}`);
    const adminImage = adminPage.getByRole('img', { name: 'Attachment 1', exact: true });
    await expect(adminImage).toBeVisible();
    await expect.poll(() => adminImage.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await adminPage.locator('#admin-status').selectOption('ASSIGNED');
    await adminPage.locator('#admin-dept').selectOption('Electrical Maintenance');
    await adminPage.getByRole('button', { name: 'Save Ticket Changes' }).click();
    await expect.poll(async () => (await service.from('issues').select('status').eq('id', id).single()).data?.status).toBe('ASSIGNED');
    await adminPage.reload();
    await adminPage.locator('#admin-status').selectOption('RESOLVED');
    await adminPage.locator('#admin-resolution').fill('The damaged light was repaired.');
    await adminPage.getByRole('button', { name: 'Save Ticket Changes' }).click();
    await expect.poll(async () => (await service.from('issues').select('status').eq('id', id).single()).data?.status).toBe('RESOLVED');

    await page.reload();
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByText('Issue Resolved', { exact: true })).toBeVisible();
    await expect(page.getByText(`Work on ticket ${ticket} is complete. You have 7 days to verify the resolution.`)).toBeVisible();

    const foreignPage = await foreignContext.newPage();
    expect((await foreignPage.request.post('/api/auth/login', { data: { email: foreignEmail, password, portal: 'STUDENT' } })).status()).toBe(200);
    expect((await foreignPage.request.post('/api/organisations', { headers: { Origin: 'http://localhost:3000' }, data: { slug: slugB } })).status()).toBe(200);
    expect((await foreignPage.request.post('/api/upload/signed-url', { data: { action: 'view', issueId: id, path: object } })).status()).toBe(404);
  } finally {
    await adminContext.close();
    await foreignContext.close();
  }
});
