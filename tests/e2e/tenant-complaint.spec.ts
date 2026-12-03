import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

const localUrl = process.env.LOCAL_TEST_SUPABASE_URL;
const localServiceKey = process.env.LOCAL_TEST_SERVICE_ROLE_KEY;
test.skip(localUrl !== 'http://127.0.0.1:60321' || !localServiceKey, 'Requires the disposable complaint-creation replay project.');

test('student selects an organisation and submits a tenant-owned complaint', async ({ page }) => {
  if (localUrl !== 'http://127.0.0.1:60321' || !localServiceKey) throw new Error('Unexpected test database target');
  const service = createClient(localUrl, localServiceKey, { auth: { persistSession: false } });
  const suffix = randomUUID(), organisationId = randomUUID();
  const slug = `browser-${suffix}`, email = `browser-${suffix}@example.test`, password = `Local-${randomUUID()}!`;
  const user = await service.auth.admin.createUser({ email, password, email_confirm: true });
  expect(user.error).toBeNull();
  expect((await service.from('organisations').insert({ id: organisationId, name: 'Browser Test Campus', slug, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() })).error).toBeNull();
  expect((await service.from('organisation_settings').insert({ organisation_id: organisationId, ticket_numbering: { prefix: 'WEB' } })).error).toBeNull();
  expect((await service.from('categories').insert({ organisation_id: organisationId, code: 'BROWSER', name: 'Browser category' })).error).toBeNull();
  expect((await service.from('organisation_memberships').insert({ organisation_id: organisationId, user_id: user.data.user!.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
  const login = await page.request.post('/api/auth/login', { data: { email, password, portal: 'STUDENT' } });
  expect(login.status()).toBe(200);
  await page.goto('/report');
  await expect(page.locator('#organisation option', { hasText: 'Browser Test Campus' })).toHaveCount(1);
  await Promise.all([page.waitForEvent('load'), page.locator('#organisation').selectOption(slug)]);
  await expect(page.getByRole('button', { name: 'Browser category' })).toBeVisible();
  await page.locator('#issue-title').fill('Broken browser fixture');
  await page.locator('#issue-description').fill('The local fixture needs repair.');
  await page.getByRole('button', { name: 'Continue to Location' }).click();
  await page.locator('#custom-building').fill('Browser Block');
  await page.locator('#custom-floor').fill('1');
  await page.locator('#custom-room').fill('101');
  await page.getByRole('button', { name: 'Continue to Photos' }).click();
  await page.getByRole('button', { name: 'Submit Infrastructure Report' }).click();
  await expect(page.getByText(/WEB-\d{4}-0001/).first()).toBeVisible();
  const saved = await service.from('issues').select('organisation_id,reporter_id,category,ticket_number').eq('organisation_id', organisationId).single();
  expect(saved.error).toBeNull();
  expect(saved.data).toMatchObject({ organisation_id: organisationId, reporter_id: user.data.user!.id, category: 'BROWSER', ticket_number: expect.stringMatching(/^WEB-\d{4}-0001$/) });
});

test('switching organisations discards the previous report list', async ({ page }) => {
  if (localUrl !== 'http://127.0.0.1:60321' || !localServiceKey || !process.env.LOCAL_TEST_ANON_KEY) throw new Error('Unexpected test database target');
  const service = createClient(localUrl, localServiceKey, { auth: { persistSession: false } });
  const suffix = randomUUID(), orgA = randomUUID(), orgB = randomUUID();
  const slugA = `switch-a-${suffix}`, slugB = `switch-b-${suffix}`, email = `switch-${suffix}@example.test`, password = `Local-${randomUUID()}!`;
  const user = await service.auth.admin.createUser({ email, password, email_confirm: true });
  expect(user.error).toBeNull();
  expect((await service.from('organisations').insert([
    { id: orgA, name: 'Switch Campus A', slug: slugA, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
    { id: orgB, name: 'Switch Campus B', slug: slugB, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
  ])).error).toBeNull();
  expect((await service.from('organisation_settings').insert([{ organisation_id: orgA }, { organisation_id: orgB }])).error).toBeNull();
  expect((await service.from('organisation_memberships').insert([
    { organisation_id: orgA, user_id: user.data.user!.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
    { organisation_id: orgB, user_id: user.data.user!.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
  ])).error).toBeNull();
  expect((await service.from('categories').insert([{ organisation_id: orgA, code: 'SWITCH', name: 'Switch A' }, { organisation_id: orgB, code: 'SWITCH', name: 'Switch B' }])).error).toBeNull();
  const session = createClient(localUrl, process.env.LOCAL_TEST_ANON_KEY, { auth: { persistSession: false } });
  expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
  const common = { reporter_id: user.data.user!.id, description: 'A local switching fixture.', category: 'SWITCH', building: 'Test Block', floor: '1', room_or_area: '101' };
  expect((await session.from('issues').insert([{ ...common, organisation_id: orgA, title: 'Only campus alpha' }, { ...common, organisation_id: orgB, title: 'Only campus beta' }])).error).toBeNull();
  expect((await page.request.post('/api/auth/login', { data: { email, password, portal: 'STUDENT' } })).status()).toBe(200);
  await page.goto('/my-reports');
  await expect(page.locator('#organisation option', { hasText: 'Switch Campus A' })).toHaveCount(1);
  await Promise.all([page.waitForEvent('load'), page.locator('#organisation').selectOption(slugA)]);
  await expect(page.getByText('Only campus alpha')).toBeVisible();
  await expect(page.getByText('Only campus beta')).toHaveCount(0);
  await expect(page.locator('#organisation option', { hasText: 'Switch Campus B' })).toHaveCount(1);
  await Promise.all([page.waitForEvent('load'), page.locator('#organisation').selectOption(slugB)]);
  await expect(page.getByText('Only campus beta')).toBeVisible();
  await expect(page.getByText('Only campus alpha')).toHaveCount(0);
  await page.goto('/profile');
  await page.locator('#profile-sid').fill('B-777');
  await page.getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByText('Profile updated successfully.')).toBeVisible();
  await expect(page.locator('#organisation option', { hasText: 'Switch Campus A' })).toHaveCount(1);
  await Promise.all([page.waitForEvent('load'), page.locator('#organisation').selectOption(slugA)]);
  await expect(page.locator('#profile-sid')).toHaveValue('');
});
