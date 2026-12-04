import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { expect, test, type Page } from '@playwright/test';

// Dedicated disposable project only. Auth confirmations and callback allowlist
// must be enabled in its temporary config before starting the project.
const api = process.env.LOCAL_TEST_SUPABASE_URL;
const anon = process.env.LOCAL_TEST_ANON_KEY;
const serviceKey = process.env.LOCAL_TEST_SERVICE_ROLE_KEY;
const mailKind = process.env.LOCAL_AUTH_MAIL_KIND;
let lastMailboxDiagnostic = 'no inbox response received';
test.skip(api !== 'http://127.0.0.1:60321' || !anon || !serviceKey || !['mailpit', 'inbucket'].includes(mailKind ?? ''), 'Requires the separately configured local auth-email test project.');
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

function describeSafeLinks(content: string) {
  const links = [
    ...[...content.matchAll(/href=["']([^"']+)["']/gi)].map(match => match[1]),
    ...(content.match(/https?:\/\/[^\s"'<>]+/g) ?? []),
  ];
  return links.flatMap(link => {
    try {
      const parsed = new URL(link.replaceAll('&amp;', '&').replace(/[),.]+$/, ''));
      const redirect = parsed.searchParams.get('redirect_to');
      const redirectPath = redirect ? new URL(redirect).origin + new URL(redirect).pathname : 'none';
      return [`${parsed.origin}${parsed.pathname};type=${parsed.searchParams.get('type') ?? 'none'};redirect=${redirectPath}`];
    } catch {
      return [];
    }
  }).join(',');
}

async function latestMailHtml(email: string): Promise<string> {
  if (mailKind === 'mailpit') {
    const res = await fetch(`http://127.0.0.1:60324/view/latest.html?query=${encodeURIComponent(`to:${email}`)}`);
    const content = res.ok ? await res.text() : '';
    lastMailboxDiagnostic = `mailpit status=${res.status} bytes=${content.length} links=${describeSafeLinks(content) || 'none'}`;
    return content;
  }
  const mailbox = email.split('@')[0];
  const mailboxUrl = `http://127.0.0.1:60324/api/v1/mailbox/${encodeURIComponent(mailbox)}`;
  const listResponse = await fetch(mailboxUrl);
  if (!listResponse.ok) {
    lastMailboxDiagnostic = `inbucket list status=${listResponse.status}`;
    return '';
  }
  const messages = await listResponse.json() as { id: string; posixMillis?: number }[];
  const latest = [...messages].sort((a, b) => (b.posixMillis ?? 0) - (a.posixMillis ?? 0))[0];
  if (!latest?.id) {
    lastMailboxDiagnostic = `inbucket list status=${listResponse.status} messages=0`;
    return '';
  }
  const res = await fetch(`${mailboxUrl}/${encodeURIComponent(latest.id)}`);
  if (!res.ok) {
    lastMailboxDiagnostic = `inbucket message status=${res.status}`;
    return '';
  }
  const message = await res.json() as {
    body?: { html?: string; text?: string };
    html?: string;
    text?: string;
  };
  const content = message.body?.html ?? message.body?.text ?? message.html ?? message.text ?? '';
  lastMailboxDiagnostic = `inbucket status=${res.status} fields=${Object.keys(message).sort().join(',') || 'none'} bytes=${content.length} links=${describeSafeLinks(content) || 'none'}`;
  return content;
}
async function waitForLocalAuthLink(email: string, expectedType: 'signup' | 'recovery'): Promise<string> {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const html = await latestMailHtml(email);
    const links = [
      ...[...html.matchAll(/href=["']([^"']+)["']/gi)].map(match => match[1]),
      ...(html.match(/https?:\/\/[^\s"'<>]+/g) ?? []),
    ];
    for (const link of links) {
      const candidate = link.replaceAll('&amp;', '&').replace(/[),.]+$/, '');
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(parsed.hostname) || parsed.port !== '60321' || parsed.pathname !== '/auth/v1/verify' || parsed.searchParams.get('type') !== expectedType) continue;
        const redirect = new URL(parsed.searchParams.get('redirect_to') ?? 'http://localhost:3000/auth/callback');
        if (redirect.origin !== 'http://localhost:3000' || redirect.pathname !== '/auth/callback') continue;
        return parsed.toString();
      } catch { /* Ignore malformed links without exposing message contents. */ }
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Local ${expectedType} email did not contain an allowed callback (${lastMailboxDiagnostic}).`);
}
async function followLinkWithoutLogging(page: Page, href: string) {
  // Never send the token-bearing URL to assertions, reporters, traces or logs.
  await page.evaluate((url) => { setTimeout(() => window.location.assign(url), 0); }, href);
}

test('website registration verifies local email and password recovery sets a new password', async ({ page, browser }) => {
  test.setTimeout(90000);
  if (api !== 'http://127.0.0.1:60321' || !anon || !serviceKey || !['mailpit', 'inbucket'].includes(mailKind ?? '')) throw new Error('Unexpected local target.');
  const projectId = process.env.CAMPUSFIX_INTEGRATION_PROJECT_ID;
  if (!/^CampusFixStab[A-Za-z0-9]+$/.test(projectId ?? '')) throw new Error('Unexpected local Supabase project.');
  const db = execFileSync('docker', ['port', `supabase_db_${projectId}`, '5432/tcp'], { encoding: 'utf8' });
  const gateway = execFileSync('docker', ['port', `supabase_kong_${projectId}`, '8000/tcp'], { encoding: 'utf8' });
  const mailContainer = process.env.LOCAL_AUTH_MAIL_CONTAINER ?? '';
  if (!new RegExp(`^supabase_(?:inbucket|mailpit)_${projectId}$`).test(mailContainer)) throw new Error('Unexpected local email container.');
  const mail = execFileSync('docker', ['port', mailContainer, '8025/tcp'], { encoding: 'utf8' });
  if (!/(?:^|:)60322(?:\s|$)/m.test(db) || !/(?:^|:)60321(?:\s|$)/m.test(gateway) || !/(?:^|:)60324(?:\s|$)/m.test(mail)) throw new Error('Unexpected local container port.');
  const service = createClient(api, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const suffix = randomUUID(), email = `auth-browser-${suffix}@example.test`, password = `Local-${randomUUID()}!`, newPassword = `Reset-${randomUUID()}!`;
  await page.goto('/student/register');
  await page.locator('#fullName').fill('Local Browser Student');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('#confirmPassword').fill(password);
  await page.getByRole('button', { name: 'Register Student Account' }).click();
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
  const profile = await service.from('profiles').select('id').eq('email', email).single();
  expect(profile.error).toBeNull();
  if (!profile.data) throw new Error('Local profile not created.');
  const before = await service.auth.admin.getUserById(profile.data.id);
  expect(Boolean(before.data.user?.email_confirmed_at)).toBe(false);
  const confirmLink = await waitForLocalAuthLink(email, 'signup');
  await followLinkWithoutLogging(page, confirmLink);
  await expect.poll(() => new URL(page.url()).pathname).toBe('/dashboard');
  const verified = await service.auth.admin.getUserById(profile.data.id);
  expect(Boolean(verified.data.user?.email_confirmed_at)).toBe(true);

  // Respect the disposable project's configured one-second Auth email interval.
  await new Promise(resolve => setTimeout(resolve, 1100));
  const recoveryContext = await browser.newContext({ baseURL: 'http://localhost:3000' });
  try {
    const recoveryPage = await recoveryContext.newPage();
    await recoveryPage.goto('/forgot-password?portal=student');
    await recoveryPage.locator('#email').fill(email);
    await recoveryPage.getByRole('button', { name: 'Send reset link' }).click();
    await expect(recoveryPage.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
    const recoveryLink = await waitForLocalAuthLink(email, 'recovery');
    await followLinkWithoutLogging(recoveryPage, recoveryLink);
    await expect.poll(() => new URL(recoveryPage.url()).pathname).toBe('/reset-password');
    await recoveryPage.locator('#password').fill(newPassword);
    await recoveryPage.locator('#confirmation').fill(newPassword);
    await expect(recoveryPage.getByRole('heading', {
      name: 'Reset your password',
      exact: true,
    })).toBeVisible();

    const updateResponsePromise = recoveryPage.waitForResponse(
      response =>
        new URL(response.url()).pathname === '/auth/v1/user' &&
        response.request().method() === 'PUT',
      { timeout: 15000 }
    );

    await recoveryPage.getByRole('button', { name: 'Update password' }).click();

    const updateResponse = await updateResponsePromise;
    console.log('Password update HTTP status:', updateResponse.status());

    if (!updateResponse.ok()) {
      const body = await updateResponse.json().catch(() => ({}));
      console.log('Password update error code:', body.error_code ?? body.code ?? 'unknown');
      console.log('Password update error:', body.msg ?? body.message ?? 'unknown');
    }

    expect(updateResponse.ok()).toBe(true);
    const freshSession = createClient(api, anon, { auth: { persistSession: false, autoRefreshToken: false } });

    await expect.poll(async () => {
      const login = await freshSession.auth.signInWithPassword({
        email,
        password: newPassword,
      });
      return !login.error && Boolean(login.data.user);
    }, {
      message: 'The updated password must authenticate successfully',
      timeout: 10000,
      intervals: [500, 1000, 2000],
    }).toBe(true);

    await expect.poll(
      () => new URL(recoveryPage.url()).pathname,
      { timeout: 10000 }
    ).not.toBe('/reset-password');
  } finally {
    await recoveryContext.close();
  }
});
