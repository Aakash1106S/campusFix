import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import { expect, test, type Browser, type Page } from '@playwright/test';

const api = process.env.LOCAL_TEST_SUPABASE_URL, key = process.env.LOCAL_TEST_SERVICE_ROLE_KEY;
test.skip(api !== 'http://127.0.0.1:60321' || !key || process.env.CAMPUSFIX_EMAIL_API_URL !== 'http://127.0.0.1:60555/emails', 'Requires the guarded disposable invitation project and local mail sink.');
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function rejectInvitation(browser: Browser, email: string, password: string, link: string) {
  const context = await browser.newContext({ baseURL: 'http://localhost:3000' });
  try {
    const page: Page = await context.newPage();
    await page.goto('/student/login');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/dashboard');
    // Navigate without exposing the token-bearing fragment in assertions/logs.
    await page.evaluate((href) => { setTimeout(() => window.location.assign(href), 0); }, link);
    await expect.poll(() => new URL(page.url()).pathname).toBe('/admin/invitation');
    await page.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(page.getByRole('status')).toHaveText('Invitation unavailable or no longer valid.');
  } finally {
    await context.close();
  }
}

test('revoked and expired administrator invitations cannot grant access', async ({ page, browser }) => {
  test.setTimeout(120000);
  if (api !== 'http://127.0.0.1:60321' || !key || process.env.CAMPUSFIX_EMAIL_API_URL !== 'http://127.0.0.1:60555/emails') throw new Error('Unexpected local target.');
  const db = execFileSync('docker', ['port', 'supabase_db_CampusFixStabInventory', '5432/tcp'], { encoding: 'utf8' });
  const gateway = execFileSync('docker', ['port', 'supabase_kong_CampusFixStabInventory', '8000/tcp'], { encoding: 'utf8' });
  if (!/(?:^|:)60322(?:\s|$)/m.test(db) || !/(?:^|:)60321(?:\s|$)/m.test(gateway)) throw new Error('Unexpected local container port.');
  const deliveries: { to: string[]; text: string }[] = [];
  const sink = createServer((request, response) => {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', () => {
      try { deliveries.push(JSON.parse(body)); response.writeHead(200); response.end('{}'); }
      catch { response.writeHead(400); response.end('{}'); }
    });
  });
  await new Promise<void>((resolve, reject) => { sink.once('error', reject); sink.listen(60555, '127.0.0.1', resolve); });
  const service = createClient(api, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const suffix = randomUUID(), organisation = randomUUID(), password = `Local-${randomUUID()}!`;
  const adminEmail = `negative-admin-${suffix}@example.test`, revokedEmail = `negative-revoked-${suffix}@example.test`, expiredEmail = `negative-expired-${suffix}@example.test`;
  try {
    const admin = await service.auth.admin.createUser({ email: adminEmail, password, email_confirm: true });
    const revoked = await service.auth.admin.createUser({ email: revokedEmail, password, email_confirm: true });
    const expired = await service.auth.admin.createUser({ email: expiredEmail, password, email_confirm: true });
    expect(admin.error).toBeNull(); expect(revoked.error).toBeNull(); expect(expired.error).toBeNull();
    expect((await service.from('organisations').insert({ id: organisation, name: 'Invitation Negative Campus', slug: `invite-negative-${suffix}`, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('organisation_settings').insert({ organisation_id: organisation })).error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: organisation, user_id: admin.data.user!.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    await page.goto('/admin/login');
    await page.locator('#email').fill(adminEmail);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/admin/dashboard');
    await page.goto('/admin/users');
    await page.locator('#invite-email').fill(revokedEmail);
    await page.getByRole('button', { name: 'Send invitation' }).click();
    await expect(page.getByRole('status')).toHaveText('Invitation sent.');
    await expect.poll(() => deliveries.some(item => item.to.includes(revokedEmail))).toBe(true);
    const revokedMessage = deliveries.find(item => item.to.includes(revokedEmail));
    const revokedLink = revokedMessage?.text.match(/http:\/\/localhost:3000\/admin\/invitation#invitation=[0-9a-f]{64}/)?.[0];
    if (!revokedLink) throw new Error('Expected a local invitation.');
    const revokedRow = page.locator('li').filter({ hasText: revokedEmail });
    await revokedRow.getByRole('button', { name: 'Revoke' }).click();
    await expect(page.getByRole('status')).toHaveText('Invitation revoked.');
    await rejectInvitation(browser, revokedEmail, password, revokedLink);
    expect((await service.from('organisation_memberships').select('id').eq('organisation_id', organisation).eq('user_id', revoked.data.user!.id)).data).toEqual([]);

    await page.locator('#invite-email').fill(expiredEmail);
    await page.getByRole('button', { name: 'Send invitation' }).click();
    await expect(page.getByRole('status')).toHaveText('Invitation sent.');
    await expect.poll(() => deliveries.some(item => item.to.includes(expiredEmail))).toBe(true);
    const expiredMessage = deliveries.find(item => item.to.includes(expiredEmail));
    const expiredLink = expiredMessage?.text.match(/http:\/\/localhost:3000\/admin\/invitation#invitation=[0-9a-f]{64}/)?.[0];
    if (!expiredLink) throw new Error('Expected a local invitation.');
    const invitation = await service.from('organisation_admin_invitations').select('id,status').eq('organisation_id', organisation).eq('email', expiredEmail).single();
    expect(invitation.error).toBeNull();
    if (!invitation.data || invitation.data.status !== 'PENDING') throw new Error('Expected the local pending invitation.');
    // Make only this disposable fixture old enough to be expired while retaining
    // the database constraint expires_at > created_at.
    const result = await service.from('organisation_admin_invitations').update({ created_at: new Date(Date.now() - 172800000).toISOString(), expires_at: new Date(Date.now() - 86400000).toISOString() }).eq('id', invitation.data.id).eq('organisation_id', organisation).eq('status', 'PENDING');
    expect(result.error).toBeNull();
    await rejectInvitation(browser, expiredEmail, password, expiredLink);
    expect((await service.from('organisation_memberships').select('id').eq('organisation_id', organisation).eq('user_id', expired.data.user!.id)).data).toEqual([]);
  } finally {
    await new Promise<void>(resolve => sink.close(() => resolve()));
  }
});
