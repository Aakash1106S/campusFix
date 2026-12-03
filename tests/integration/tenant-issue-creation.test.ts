import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.API_URL ?? '';
const parsed = new URL(url);
if (parsed.hostname !== '127.0.0.1' || parsed.port !== '60321' || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) {
  throw new Error('Requires the disposable local Supabase replay project at 127.0.0.1:60321.');
}
const service = createClient(url, process.env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const origin = 'http://localhost:3005';

describe('tenant complaint creation through real HTTP and Auth', () => {
  it('enforces selector, category, membership, ownership and independent tickets', async () => {
    const suffix = randomUUID();
    const orgA = randomUUID(), orgB = randomUUID();
    const slugA = `report-a-${suffix}`, slugB = `report-b-${suffix}`;
    const email = `report-${suffix}@example.test`, password = `Local-${randomUUID()}!`;
    const user = await service.auth.admin.createUser({ email, password, email_confirm: true });
    expect(user.error).toBeNull();
    const userId = user.data.user!.id;
    expect((await service.from('organisations').insert([
      { id: orgA, name: 'Report A', slug: slugA, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
      { id: orgB, name: 'Report B', slug: slugB, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
    ])).error).toBeNull();
    expect((await service.from('organisation_settings').insert([
      { organisation_id: orgA, ticket_numbering: { prefix: 'AAA' }, ai_enabled: true },
      { organisation_id: orgB, ticket_numbering: { prefix: 'BBB' }, ai_enabled: false },
    ])).error).toBeNull();
    expect((await service.from('categories').insert([
      { organisation_id: orgA, code: 'ONLY_A', name: 'Only A' },
      { organisation_id: orgB, code: 'ONLY_B', name: 'Only B' },
    ])).error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: orgA, user_id: userId, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    const session = createClient(url, process.env.ANON_KEY!, { auth: { persistSession: false } });
    expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect((await session.from('categories').insert({ organisation_id: orgA, code: 'FORBIDDEN', name: 'Forbidden' })).error).not.toBeNull();
    const adminEmail = `report-admin-${suffix}@example.test`;
    const adminUser = await service.auth.admin.createUser({ email: adminEmail, password, email_confirm: true });
    expect(adminUser.error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: orgA, user_id: adminUser.data.user!.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    const admin = createClient(url, process.env.ANON_KEY!, { auth: { persistSession: false } });
    expect((await admin.auth.signInWithPassword({ email: adminEmail, password })).error).toBeNull();
    expect((await admin.from('categories').insert({ organisation_id: orgA, code: 'ADMIN_ADDED', name: 'Admin added' })).error).toBeNull();
    expect((await admin.from('categories').insert({ organisation_id: orgB, code: 'FORBIDDEN', name: 'Forbidden' })).error).not.toBeNull();
    const login = await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, portal: 'STUDENT' }) });
    expect(login.status).toBe(200);
    const authCookies = login.headers.getSetCookie().map(cookie => cookie.split(';')[0]).join('; ');
    expect(authCookies).toContain('sb-');
    const select = (slug: string) => fetch(`${origin}/api/organisations`, { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie: authCookies }, body: JSON.stringify({ slug }) });
    expect((await select(slugB)).status).toBe(403);
    const selected = await select(slugA);
    expect(selected.status).toBe(200);
    const cookie = `${authCookies}; ${selected.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')}`;
    const issue = { title: 'Broken fixture', description: 'The fixture needs repair.', category: 'ONLY_A', priority: 'MEDIUM', building: 'Block A', floor: '1', room_or_area: '101' };
    expect((await service.from('profiles').update({ role: 'ADMIN' }).eq('id', adminUser.data.user!.id)).error).toBeNull();
    expect((await admin.from('issues').insert({ ...issue, organisation_id: orgA, reporter_id: userId })).error).not.toBeNull();
    expect((await admin.from('issues').insert({ ...issue, organisation_id: orgA, reporter_id: adminUser.data.user!.id, status: 'RESOLVED' })).error).not.toBeNull();
    const create = (payload: object, requestCookie = cookie) => fetch(`${origin}/api/issues`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: requestCookie }, body: JSON.stringify({ organisation_slug: slugA, ...payload }) });
    expect((await create(issue, `${authCookies}; campusfix-organisation=${slugB}`)).status).toBe(401);
    const directB = await session.from('issues').insert({ ...issue, organisation_id: orgB, reporter_id: userId, category: 'ONLY_B' });
    expect(directB.error).not.toBeNull();
    const crossCategory = await create({ ...issue, category: 'ONLY_B' });
    expect(crossCategory.status).toBe(400);
    const createdA = await create(issue);
    const bodyA = await createdA.json();
    expect(createdA.status, JSON.stringify(bodyA)).toBe(201);
    // The local app test server runs without a service key; AI opt-in must not
    // leave the complaint in a permanently pending state.
    expect(bodyA.issue).toMatchObject({ organisation_id: orgA, reporter_id: userId, ai_status: 'UNAVAILABLE', ticket_number: expect.stringMatching(/^AAA-\d{4}-0001$/) });
    expect((await service.from('issues').select('ai_status').eq('id', bodyA.issue.id).single()).data).toEqual({ ai_status: 'UNAVAILABLE' });
    const signed = await fetch(`${origin}/api/upload/signed-url`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ action: 'upload', issueId: bodyA.issue.id, fileName: 'fixture.jpg', contentType: 'image/jpeg' }) });
    const signedBody = await signed.json();
    expect(signed.status, JSON.stringify(signedBody)).toBe(200);
    expect(signedBody.path).toMatch(new RegExp(`^organisations/${orgA}/issues/${bodyA.issue.id}/`));
    const upload = await session.storage.from('issue-attachments').uploadToSignedUrl(signedBody.path, signedBody.token, new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }));
    expect(upload.error).toBeNull();
    const attach = await fetch(`${origin}/api/issues/${bodyA.issue.id}/attachments`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ photo_urls: [signedBody.path] }) });
    expect(attach.status, await attach.text()).toBe(200);
    const wrongPath = `organisations/${orgB}/issues/${bodyA.issue.id}/forged.jpg`;
    expect((await session.storage.from('issue-attachments').upload(wrongPath, new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }))).error).not.toBeNull();
    const legacyPath = `issues/${bodyA.issue.id}/legacy.jpg`;
    expect((await service.storage.from('issue-attachments').upload(legacyPath, new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }))).error).toBeNull();
    expect((await session.storage.from('issue-attachments').createSignedUrl(legacyPath, 60)).error).toBeNull();
    expect((await session.storage.from('issue-attachments').upload(`issues/${bodyA.issue.id}/new.jpg`, new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }))).error).not.toBeNull();
    const move = await session.from('issues').update({ organisation_id: orgB }).eq('id', bodyA.issue.id).select();
    expect(move.error !== null || move.data?.length === 0).toBe(true);
    expect((await service.from('organisation_memberships').insert({ organisation_id: orgB, user_id: userId, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    const form = await fetch(`${origin}/report`, { headers: { cookie } });
    const formHtml = await form.text();
    expect(form.status).toBe(200);
    expect(formHtml).toContain('Only A');
    expect(formHtml).not.toContain('Only B');
    expect((await session.from('issues').insert({ ...issue, organisation_id: orgA, reporter_id: userId, category: 'ONLY_B' })).error).not.toBeNull();
    expect((await session.from('issues').insert({ ...issue, reporter_id: userId })).error).not.toBeNull();
    expect((await create({ ...issue, category: 'ONLY_B' })).status).toBe(400);
    const selectedB = await select(slugB);
    expect(selectedB.status).toBe(200);
    const cookieB = `${authCookies}; ${selectedB.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')}`;
    expect((await create(issue, cookieB)).status).toBe(409);
    const createdB = await create({ ...issue, organisation_slug: slugB, category: 'ONLY_B' }, cookieB);
    const bodyB = await createdB.json();
    expect(createdB.status, JSON.stringify(bodyB)).toBe(201);
    expect(bodyB.issue).toMatchObject({ organisation_id: orgB, reporter_id: userId, ticket_number: expect.stringMatching(/^BBB-\d{4}-0001$/) });
    const foreignIssue = await admin.from('issues').select('id').eq('id', bodyB.issue.id);
    expect(foreignIssue.error).toBeNull();
    expect(foreignIssue.data).toEqual([]);
    const otherEmail = `report-other-${suffix}@example.test`;
    const otherUser = await service.auth.admin.createUser({ email: otherEmail, password, email_confirm: true });
    expect(otherUser.error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: orgB, user_id: otherUser.data.user!.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('profiles').update({ role: 'ADMIN' }).eq('id', otherUser.data.user!.id)).error).toBeNull();
    const otherAdmin = createClient(url, process.env.ANON_KEY!, { auth: { persistSession: false } });
    expect((await otherAdmin.auth.signInWithPassword({ email: otherEmail, password })).error).toBeNull();
    const foreignAttachment = await otherAdmin.storage.from('issue-attachments').createSignedUrl(signedBody.path, 60);
    expect(foreignAttachment.error).not.toBeNull();
  }, 30000);
});
