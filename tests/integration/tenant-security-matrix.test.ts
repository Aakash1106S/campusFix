import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (!['http://127.0.0.1:57321', 'http://127.0.0.1:60321'].includes(url) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires an explicitly isolated local test project.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, options);
const anon = createClient(url, process.env.ANON_KEY, options);

describe('authenticated tenant and privileged operation matrix', () => {
  it('isolates tenant data, roles, membership, storage, service functions and suspension', async () => {
    const suffix = randomUUID(), a = randomUUID(), b = randomUUID(), password = `Local-${randomUUID()}!`;
    async function user(label: string) {
      const email = `${label}-${suffix}@example.test`;
      const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
      expect(created.error).toBeNull();
      const session = createClient(url, process.env.ANON_KEY!, options);
      expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
      return { id: created.data.user!.id, session };
    }
    const studentA = await user('matrix-student-a'), adminA = await user('matrix-admin-a'), adminB = await user('matrix-admin-b'), owner = await user('matrix-owner');
    expect((await service.from('organisations').insert([
      { id: a, name: 'Security A', slug: `matrix-a-${suffix}`, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString() },
      { id: b, name: 'Security B', slug: `matrix-b-${suffix}`, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString() },
    ])).error).toBeNull();
    expect((await service.from('organisation_settings').insert([{ organisation_id: a }, { organisation_id: b }])).error).toBeNull();
    expect((await service.from('organisation_memberships').insert([
      { organisation_id: a, user_id: studentA.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: a, user_id: adminA.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: b, user_id: adminB.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
    ])).error).toBeNull();
    expect((await service.from('platform_owners').insert({ user_id: owner.id })).error).toBeNull();
    expect((await service.from('categories').insert([{ organisation_id: a, code: 'SECURITYA', name: 'Category A' }, { organisation_id: b, code: 'SECURITYB', name: 'Category B' }])).error).toBeNull();
    const body = { organisation_id: a, reporter_id: studentA.id, title: 'Matrix test issue', description: 'A disposable tenant security test.', category: 'SECURITYA', building: 'Block A', floor: '1', room_or_area: '101' };
    const issue = await studentA.session.from('issues').insert(body).select('*').single();
    expect(issue.error).toBeNull();
    const id = issue.data!.id;
    const foreignCategory = await studentA.session.from('issues').insert({ ...body, category: 'SECURITYB' });
    expect(foreignCategory.error).not.toBeNull();
    const foreignOwnership = await studentA.session.from('issues').insert({ ...body, organisation_id: b, category: 'SECURITYB' });
    expect(foreignOwnership.error).not.toBeNull();
    expect((await anon.from('issues').select('id').eq('id', id)).data ?? []).toEqual([]);
    expect((await adminB.session.from('issues').select('id').eq('id', id)).data ?? []).toEqual([]);
    expect((await owner.session.from('issues').select('id').eq('id', id)).data ?? []).toEqual([]);
    expect((await adminA.session.from('issues').select('id').eq('id', id)).data).toEqual([{ id }]);
    expect((await adminB.session.rpc('update_tenant_issue', { p_issue_id: id, p_organisation_id: a, p_changes: { status: 'UNDER_REVIEW' } })).error).not.toBeNull();
    expect((await adminB.session.rpc('add_issue_note', { p_issue_id: id, p_comment: 'foreign note', p_is_internal: true })).error).not.toBeNull();
    expect((await studentA.session.rpc('update_organisation_membership', { p_organisation_id: a, p_user_id: studentA.id, p_role: 'ORG_ADMIN' })).error).not.toBeNull();
    expect((await adminB.session.rpc('update_organisation_membership', { p_organisation_id: a, p_user_id: studentA.id, p_role: 'ORG_ADMIN' })).error).not.toBeNull();
    expect((await studentA.session.from('organisation_memberships').insert({ organisation_id: b, user_id: studentA.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).not.toBeNull();
    expect((await studentA.session.from('profiles').update({ role: 'ADMIN' }).eq('id', studentA.id)).error).not.toBeNull();
    expect((await adminA.session.rpc('owner_list_organisations')).error).not.toBeNull();
    expect((await studentA.session.rpc('bootstrap_platform_owner', { p_user_id: studentA.id })).error).not.toBeNull();
    expect((await adminA.session.rpc('reserve_organisation_ticket', { p_organisation_id: b, p_year: 2026 })).error).not.toBeNull();
    expect((await adminA.session.rpc('replace_issue_attachment_references', { p_issue_id: id, p_organisation_id: a, p_old_photos: [], p_old_resolution: [], p_new_photos: [], p_new_resolution: [] })).error).not.toBeNull();
    const changedOwner = await adminA.session.from('issues').update({ organisation_id: b }).eq('id', id).select();
    expect(changedOwner.error !== null || changedOwner.data?.length === 0).toBe(true);
    const object = `organisations/${a}/issues/${id}/matrix.jpg`;
    expect((await studentA.session.storage.from('issue-attachments').upload(object, new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }))).error).toBeNull();
    expect((await adminB.session.storage.from('issue-attachments').download(object)).error).not.toBeNull();
    expect((await owner.session.storage.from('issue-attachments').download(object)).error).not.toBeNull();
    expect((await adminA.session.storage.from('issue-attachments').download(object)).error).toBeNull();
    expect((await service.from('organisations').update({ status: 'SUSPENDED' }).eq('id', a)).error).toBeNull();
    expect((await studentA.session.from('issues').select('id').eq('id', id)).data ?? []).toEqual([]);
    expect((await adminA.session.from('issues').select('id').eq('id', id)).data ?? []).toEqual([]);
    expect((await studentA.session.storage.from('issue-attachments').download(object)).error).not.toBeNull();
    expect((await adminA.session.rpc('update_tenant_issue', { p_issue_id: id, p_organisation_id: a, p_changes: { status: 'UNDER_REVIEW' } })).error).not.toBeNull();
  }, 30000);
});
