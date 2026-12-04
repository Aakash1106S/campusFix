import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import { expect, test, type Page } from '@playwright/test';

const api = process.env.LOCAL_TEST_SUPABASE_URL, key = process.env.LOCAL_TEST_SERVICE_ROLE_KEY;
const mailKind = process.env.LOCAL_AUTH_MAIL_KIND, mailContainer = process.env.LOCAL_AUTH_MAIL_CONTAINER;
test.skip(api !== 'http://127.0.0.1:60321' || !key || !['mailpit', 'inbucket'].includes(mailKind ?? '') || process.env.CAMPUSFIX_EMAIL_API_URL !== 'http://127.0.0.1:60555/emails', 'Requires the disposable local AuthMail project and local invitation sink.');
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function confirmationLink(email: string): Promise<string> {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    let html = '';
    if (mailKind === 'mailpit') {
      const res = await fetch(`http://127.0.0.1:60324/view/latest.html?query=${encodeURIComponent(`to:${email}`)}`);
      if (res.ok) html = await res.text();
    } else {
      const mailboxUrl = `http://127.0.0.1:60324/api/v1/mailbox/${encodeURIComponent(email.split('@')[0])}`;
      const listResponse = await fetch(mailboxUrl);
      if (listResponse.ok) {
        const messages = await listResponse.json() as { id: string; posixMillis?: number }[];
        const latest = [...messages].sort((a, b) => (b.posixMillis ?? 0) - (a.posixMillis ?? 0))[0];
        const res = latest?.id ? await fetch(`${mailboxUrl}/${encodeURIComponent(latest.id)}`) : null;
        if (res?.ok) {
          const message = await res.json() as {
          body?: { html?: string; text?: string };
          html?: string;
          text?: string;
          };
          html = message.body?.html ?? message.body?.text ?? message.html ?? message.text ?? '';
        }
      }
    }
    const links = [
      ...[...html.matchAll(/href=["']([^"']+)["']/gi)].map(match => match[1]),
      ...(html.match(/https?:\/\/[^\s"'<>]+/g) ?? []),
    ];
    for (const link of links) {
      try {
        const parsed = new URL(link.replaceAll('&amp;', '&').replace(/[),.]+$/, ''));
        if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(parsed.hostname) || parsed.port !== '60321' || parsed.pathname !== '/auth/v1/verify' || parsed.searchParams.get('type') !== 'signup') continue;
        const redirect = new URL(parsed.searchParams.get('redirect_to') ?? 'http://localhost:3000/auth/callback');
        if (redirect.origin === 'http://localhost:3000' && redirect.pathname === '/auth/callback') return parsed.toString();
      } catch { /* Ignore malformed links without exposing message contents. */ }
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Local student confirmation email did not arrive with an allowed callback.');
}
async function followLocalLink(page: Page, href: string) {
  await page.evaluate((url) => { setTimeout(() => window.location.assign(url), 0); }, href);
}

test('organisation approval through student evidence, assignment, resolution and notification', async ({ page, browser }) => {
  test.setTimeout(180000);
  if (api !== 'http://127.0.0.1:60321' || !key || !['mailpit', 'inbucket'].includes(mailKind ?? '') || process.env.CAMPUSFIX_EMAIL_API_URL !== 'http://127.0.0.1:60555/emails') throw new Error('Unexpected local target.');
  const projectId = process.env.CAMPUSFIX_INTEGRATION_PROJECT_ID;
  if (!/^CampusFixStab[A-Za-z0-9]+$/.test(projectId ?? '') || !new RegExp(`^supabase_(?:inbucket|mailpit)_${projectId}$`).test(mailContainer ?? '')) throw new Error('Unexpected local mail container.');
  const db = execFileSync('docker', ['port', `supabase_db_${projectId}`, '5432/tcp'], { encoding: 'utf8' });
  const gateway = execFileSync('docker', ['port', `supabase_kong_${projectId}`, '8000/tcp'], { encoding: 'utf8' });
  const mail = execFileSync('docker', ['port', mailContainer!, '8025/tcp'], { encoding: 'utf8' });
  if (!/(?:^|:)60322(?:\s|$)/m.test(db) || !/(?:^|:)60321(?:\s|$)/m.test(gateway) || !/(?:^|:)60324(?:\s|$)/m.test(mail)) throw new Error('Unexpected local container port.');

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
  const suffix = randomUUID(), slug = `journey-${suffix}`, password = `Local-${randomUUID()}!`;
  const ownerEmail = `journey-owner-${suffix}@example.test`, adminEmail = `journey-admin-${suffix}@example.test`, studentEmail = `journey-student-${suffix}@example.test`;
  const adminContext = await browser.newContext({ baseURL: 'http://localhost:3000' });
  const studentContext = await browser.newContext({ baseURL: 'http://localhost:3000' });
  try {
    // Only control-plane owner and existing invited identity are fixtures. The
    // organisation, student, student membership and complaint all use the UI.
    const owner = await service.auth.admin.createUser({ email: ownerEmail, password, email_confirm: true });
    const admin = await service.auth.admin.createUser({ email: adminEmail, password, email_confirm: true });
    expect(owner.error).toBeNull(); expect(admin.error).toBeNull();
    expect((await service.from('platform_owners').insert({ user_id: owner.data.user!.id })).error).toBeNull();
    await page.goto('/register-organisation');
    await page.locator('#name').fill('Journey Campus');
    await page.locator('#slug').fill(slug);
    await page.locator('#organisationType').fill('College');
    await page.locator('#applicantEmail').fill(`journey-contact-${suffix}@example.test`);
    await page.locator('#administratorEmail').fill(adminEmail);
    await page.locator('#administratorName').fill('Journey Administrator');
    await page.locator('#contactName').fill('Journey Contact');
    await page.getByRole('button', { name: 'Submit application' }).click();
    await expect(page.getByRole('status')).toContainText('received for review');
    await page.goto('/platform/login');
    await page.locator('#owner-email').fill(ownerEmail);
    await page.locator('#owner-password').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/platform\/dashboard/);
    const application = page.locator('article').filter({ hasText: slug });
    await expect(application).toBeVisible();
    page.once('dialog', dialog => dialog.accept());
    await application.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('approved');
    await expect.poll(() => deliveries.some(item => item.to.includes(adminEmail))).toBe(true);
    const message = deliveries.find(item => item.to.includes(adminEmail));
    const inviteLink = message?.text.match(/http:\/\/localhost:3000\/admin\/invitation#invitation=[0-9a-f]{64}/)?.[0];
    if (!inviteLink) throw new Error('Local administrator invitation was not delivered.');
    const organisation = await service.from('organisations').select('id').eq('slug', slug).single();
    expect(organisation.error).toBeNull();
    if (!organisation.data) throw new Error('Expected the local organisation.');
    const organisationId = organisation.data.id;
    await page.close();

    const adminPage = await adminContext.newPage();
    await adminPage.goto('/student/login');
    await adminPage.locator('#email').fill(adminEmail);
    await adminPage.locator('#password').fill(password);
    await adminPage.getByRole('button', { name: 'Sign In' }).click();
    await expect.poll(() => new URL(adminPage.url()).pathname).toBe('/dashboard');
    await followLocalLink(adminPage, inviteLink);
    await expect.poll(() => new URL(adminPage.url()).pathname).toBe('/admin/invitation');
    await adminPage.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(adminPage.getByRole('status')).toContainText('Invitation accepted');
    expect((await service.from('organisation_memberships').select('role,status').eq('organisation_id', organisationId).eq('user_id', admin.data.user!.id).single()).data).toEqual({ role: 'ORG_ADMIN', status: 'ACTIVE' });
    await adminPage.goto('/admin/dashboard');
    await expect(adminPage.locator('#organisation option', { hasText: 'Journey Campus' })).toHaveCount(1);
    await Promise.all([adminPage.waitForEvent('load'), adminPage.locator('#organisation').selectOption(slug)]);
    await adminPage.goto('/admin/categories');
    await adminPage.getByPlaceholder('Display Name (e.g., HVAC)').fill('Journey category');
    await adminPage.getByPlaceholder('Code (e.g., HVAC_COOLING)').fill('JOURNEY');
    await adminPage.getByRole('button', { name: 'Add Category' }).click();
    await expect(adminPage.getByText('Category "Journey category" created.')).toBeVisible();
    await adminPage.goto('/admin/settings');
    await adminPage.locator('#ticket-prefix').fill('JNY');
    await adminPage.locator('#registration-policy').selectOption('APPROVAL_REQUIRED');
    await adminPage.getByRole('button', { name: 'Save settings' }).click();
    await expect(adminPage.getByRole('status')).toHaveText('Settings saved.');

    const studentPage = await studentContext.newPage();
    await studentPage.goto('/student/register');
    await studentPage.locator('#fullName').fill('Journey Student');
    await studentPage.locator('#email').fill(studentEmail);
    await studentPage.locator('#password').fill(password);
    await studentPage.locator('#confirmPassword').fill(password);
    await studentPage.getByRole('button', { name: 'Register Student Account' }).click();
    await expect(studentPage.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
    const profile = await service.from('profiles').select('id').eq('email', studentEmail).single();
    expect(profile.error).toBeNull();
    if (!profile.data) throw new Error('Expected the local student profile.');
    expect(Boolean((await service.auth.admin.getUserById(profile.data.id)).data.user?.email_confirmed_at)).toBe(false);
    const link = await confirmationLink(studentEmail);
    await followLocalLink(studentPage, link);
    await expect.poll(() => new URL(studentPage.url()).pathname).toBe('/dashboard');
    expect(Boolean((await service.auth.admin.getUserById(profile.data.id)).data.user?.email_confirmed_at)).toBe(true);
    await studentPage.goto('/join');
    await studentPage.locator('#organisation-slug').fill(slug);
    await studentPage.locator('#membership-student-id').fill('JNY-123');
    await studentPage.getByRole('button', { name: 'Request access' }).click();
    await expect(studentPage.getByRole('status')).toContainText('administrator can review');
    const pending = await service.from('organisation_memberships').select('role,status').eq('organisation_id', organisationId).eq('user_id', profile.data.id).single();
    expect(pending.data).toEqual({ role: 'STUDENT', status: 'PENDING' });
    const denied = await studentPage.request.post('/api/organisations', { headers: { Origin: 'http://localhost:3000' }, data: { slug } });
    expect(denied.status()).toBe(403);
    await adminPage.goto('/admin/users');
    const row = adminPage.locator('tr').filter({ hasText: studentEmail });
    await expect(row.getByText('Pending review')).toBeVisible();
    const approvalButton = row.getByTestId(`membership-toggle-${profile.data.id}`);
    await expect(approvalButton).toHaveText('Approve request');
    await approvalButton.click();
    await expect(row.getByText('Active')).toBeVisible();
    expect((await service.from('organisation_memberships').select('role,status,student_id_number').eq('organisation_id', organisationId).eq('user_id', profile.data.id).single()).data).toEqual({ role: 'STUDENT', status: 'ACTIVE', student_id_number: 'JNY-123' });

    await studentPage.goto('/report');
    await expect(studentPage.locator('#organisation option', { hasText: 'Journey Campus' })).toHaveCount(1);
    await Promise.all([studentPage.waitForEvent('load'), studentPage.locator('#organisation').selectOption(slug)]);
    await expect(studentPage.getByRole('button', { name: 'Journey category' })).toBeVisible();
    await studentPage.locator('#issue-title').fill('Journey fixture light');
    await studentPage.locator('#issue-description').fill('A local classroom light needs repair.');
    await studentPage.getByRole('button', { name: 'Continue to Location' }).click();
    await studentPage.locator('#custom-building').fill('Journey Block');
    await studentPage.locator('#custom-floor').fill('1');
    await studentPage.locator('#custom-room').fill('101');
    await studentPage.getByRole('button', { name: 'Continue to Photos' }).click();
    await studentPage.locator('input[type=file]').setInputFiles({ name: 'journey.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a7sAAAAASUVORK5CYII=', 'base64') });
    await studentPage.getByRole('button', { name: 'Submit Infrastructure Report' }).click();
    await expect(studentPage.getByRole('heading', { name: 'Report submitted' })).toBeVisible({ timeout: 30000 });
    await expect(studentPage.locator('main').getByRole('alert')).toHaveCount(0);
    const issue = await service.from('issues').select('id,ticket_number,organisation_id,reporter_id,photo_urls').eq('organisation_id', organisationId).eq('reporter_id', profile.data.id).single();
    expect(issue.error).toBeNull();
    if (!issue.data) throw new Error('Expected the local complaint.');
    expect(issue.data.ticket_number).toMatch(/^JNY-\d{4}-0001$/);
    expect(issue.data.photo_urls).toHaveLength(1);
    expect(issue.data.photo_urls[0].startsWith(`organisations/${organisationId}/issues/${issue.data.id}/`)).toBe(true);
    const id = issue.data.id, ticket = issue.data.ticket_number;
    await studentPage.getByRole('link', { name: 'Track This Ticket' }).click();
    const studentImage = studentPage.getByRole('img', { name: 'Attachment 1', exact: true });
    await expect(studentImage).toBeVisible();
    await expect.poll(() => studentImage.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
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
    await studentPage.reload();
    await studentPage.getByRole('button', { name: 'Notifications' }).click();
    await expect(studentPage.getByText('Issue Resolved', { exact: true })).toBeVisible();
    await expect(studentPage.getByText(`Work on ticket ${ticket} is complete. You have 7 days to verify the resolution.`)).toBeVisible();
  } finally {
    await adminContext.close();
    await studentContext.close();
    await new Promise<void>(resolve => sink.close(() => resolve()));
  }
});
