import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
const parsed = new URL(url);
if (parsed.hostname !== '127.0.0.1' || !['57321', '58321', '60321', '61321', '62321', '63321', '64321'].includes(parsed.port) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) {
  throw new Error('Requires a verified disposable local replay project.');
}
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, options);

describe('tenant complaint lifecycle with authenticated local sessions', () => {
  it('authorizes by membership and stamps tenant-owned history and notifications', async () => {
    const suffix = randomUUID(), orgA = randomUUID(), orgB = randomUUID();
    const password = `Local-${randomUUID()}!`;
    async function makeUser(prefix: string) {
      const email = `${prefix}-${suffix}@example.test`;
      const result = await service.auth.admin.createUser({ email, password, email_confirm: true });
      expect(result.error).toBeNull();
      const session = createClient(url, process.env.ANON_KEY!, options);
      expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
      return { id: result.data.user!.id, session };
    }
    const student = await makeUser('lifecycle-student');
    const tenantAdmin = await makeUser('lifecycle-admin');
    const foreignAdmin = await makeUser('lifecycle-foreign');
    expect((await service.from('profiles').update({ role: 'ADMIN' }).eq('id', foreignAdmin.id)).error).toBeNull();
    expect((await service.from('organisations').insert([
      { id: orgA, name: 'Lifecycle A', slug: `lifecycle-a-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
      { id: orgB, name: 'Lifecycle B', slug: `lifecycle-b-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
    ])).error).toBeNull();
    expect((await service.from('organisation_settings').insert([{ organisation_id: orgA }, { organisation_id: orgB }])).error).toBeNull();
    expect((await service.from('organisation_memberships').insert([
      { organisation_id: orgA, user_id: student.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgB, user_id: student.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgA, user_id: tenantAdmin.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgA, user_id: foreignAdmin.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgB, user_id: foreignAdmin.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
    ])).error).toBeNull();
    const escalation = await student.session.from('profiles').update({ role: 'ADMIN' }).eq('id', student.id).select();
    expect(escalation.error !== null || escalation.data?.length === 0).toBe(true);
    const globalMutation = await foreignAdmin.session.from('profiles').update({ is_active: false }).eq('id', student.id).select();
    expect(globalMutation.error !== null || globalMutation.data?.length === 0).toBe(true);
    expect((await service.from('categories').insert([{ organisation_id: orgA, code: 'FIXTURE', name: 'Fixture' }, { organisation_id: orgB, code: 'FIXTURE', name: 'Fixture B' }])).error).toBeNull();
    const created = await student.session.from('issues').insert({ organisation_id: orgA, reporter_id: student.id, title: 'Lifecycle issue', description: 'A local lifecycle test issue.', category: 'FIXTURE', building: 'Block A', floor: '1', room_or_area: '101' }).select('*').single();
    expect(created.error).toBeNull();
    const id = created.data!.id;
    const forbidden = await foreignAdmin.session.from('issues').update({ status: 'UNDER_REVIEW' }).eq('id', id).select();
    expect(forbidden.data ?? []).toEqual([]);
    expect((await foreignAdmin.session.rpc('add_issue_note', { p_issue_id: id, p_comment: 'Cross tenant note', p_is_internal: true })).error).not.toBeNull();
    // The same identity is a student in A and an administrator in B, despite
    // its legacy global ADMIN profile. Authority follows the membership.
    expect((await foreignAdmin.session.rpc('is_organisation_admin', { p_organisation_id: orgA })).data).toBe(false);
    expect((await foreignAdmin.session.rpc('is_organisation_admin', { p_organisation_id: orgB })).data).toBe(true);
    expect((await foreignAdmin.session.rpc('list_organisation_members', { p_organisation_id: orgA })).error).not.toBeNull();
    expect((await foreignAdmin.session.rpc('list_organisation_members', { p_organisation_id: orgB })).error).toBeNull();
    expect((await foreignAdmin.session.from('categories').insert({ organisation_id: orgA, code: 'DUALROLE', name: 'Denied category' })).error).not.toBeNull();
    expect((await foreignAdmin.session.from('categories').insert({ organisation_id: orgB, code: 'DUALROLE', name: 'Allowed category' })).error).toBeNull();
    const tenantBIssue = await student.session.from('issues').insert({ organisation_id: orgB, reporter_id: student.id, title: 'Other tenant issue', description: 'A local dual-role lifecycle test.', category: 'FIXTURE', building: 'Block B', floor: '1', room_or_area: '102' }).select('id').single();
    expect(tenantBIssue.error).toBeNull();
    const tenantBUpdate = await foreignAdmin.session.rpc('update_tenant_issue', { p_issue_id: tenantBIssue.data!.id, p_organisation_id: orgB, p_changes: { status: 'UNDER_REVIEW' } });
    expect(tenantBUpdate.error).toBeNull();
    expect(tenantBUpdate.data.status).toBe('UNDER_REVIEW');
    const updated = await tenantAdmin.session.from('issues').update({ status: 'UNDER_REVIEW' }).eq('id', id).select().single();
    expect(updated.error).toBeNull();
    expect(updated.data!.status).toBe('UNDER_REVIEW');
    const note = await tenantAdmin.session.rpc('add_issue_note', { p_issue_id: id, p_comment: 'Private tenant note', p_is_internal: true });
    expect(note.error).toBeNull();
    expect(note.data.organisation_id).toBe(orgA);
    const assignment = await tenantAdmin.session.from('assignments').insert({ issue_id: id, assigned_by: tenantAdmin.id, department: 'Facilities' }).select().single();
    expect(assignment.error).toBeNull();
    expect(assignment.data!.organisation_id).toBe(orgA);
    const audit = await tenantAdmin.session.from('issue_updates').select('organisation_id,is_internal').eq('issue_id', id);
    expect(audit.error).toBeNull();
    expect(audit.data!.length).toBeGreaterThanOrEqual(3);
    expect(audit.data!.every(row => row.organisation_id === orgA)).toBe(true);
    const studentAudit = await student.session.from('issue_updates').select('is_internal').eq('issue_id', id);
    expect(studentAudit.error).toBeNull();
    expect(studentAudit.data!.every(row => row.is_internal === false)).toBe(true);
    const notifications = await student.session.from('notifications').select('organisation_id,issue_id').eq('issue_id', id);
    expect(notifications.error).toBeNull();
    expect(notifications.data).toHaveLength(2);
    expect(notifications.data!.every(item => item.organisation_id === orgA && item.issue_id === id)).toBe(true);
    const rejectedTransaction = await tenantAdmin.session.rpc('update_tenant_issue', { p_issue_id: id, p_organisation_id: orgA, p_changes: { status: 'ASSIGNED', assigned_department: 'Electrical' }, p_comment: 'x'.repeat(2001) });
    expect(rejectedTransaction.error).not.toBeNull();
    const unchanged = await tenantAdmin.session.from('issues').select('status,assigned_department').eq('id', id).single();
    expect(unchanged.data).toMatchObject({ status: 'UNDER_REVIEW', assigned_department: null });
    const savedTransaction = await tenantAdmin.session.rpc('update_tenant_issue', { p_issue_id: id, p_organisation_id: orgA, p_changes: { status: 'ASSIGNED', assigned_department: 'Electrical' }, p_comment: 'Assigned by administrator', p_is_internal: true });
    expect(savedTransaction.error).toBeNull();
    expect(savedTransaction.data.status).toBe('ASSIGNED');
    const recorded = await tenantAdmin.session.from('assignments').select('organisation_id,department').eq('issue_id', id).eq('department', 'Electrical');
    expect(recorded.data).toEqual([{ organisation_id: orgA, department: 'Electrical' }]);
    const studentMutation = await student.session.from('issues').update({ priority: 'URGENT' }).eq('id', id).select();
    expect(studentMutation.error !== null || studentMutation.data?.length === 0).toBe(true);
    expect((await service.from('organisation_memberships').update({ status: 'SUSPENDED' }).eq('organisation_id', orgA).eq('user_id', tenantAdmin.id)).error).toBeNull();
    expect((await tenantAdmin.session.from('issues').select('id').eq('id', id)).data).toEqual([]);
  }, 30000);
});
