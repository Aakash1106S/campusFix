import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (!['http://127.0.0.1:57321', 'http://127.0.0.1:58321', 'http://127.0.0.1:60321', 'http://127.0.0.1:64321'].includes(url) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires a verified disposable local replay project.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, options);

describe('tenant contact and notification settings', () => {
  it('enforces tenant admin boundaries, preserves essential notifications and changes real lifecycle behavior', async () => {
    const suffix = randomUUID(), orgA = randomUUID(), orgB = randomUUID(), password = `Local-${randomUUID()}!`;
    async function user(label: string) {
      const email = `${label}-${suffix}@example.test`;
      const result = await service.auth.admin.createUser({ email, password, email_confirm: true });
      expect(result.error).toBeNull();
      const session = createClient(url, process.env.ANON_KEY!, options);
      expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
      return { id: result.data.user!.id, session };
    }
    const adminA = await user('settings-admin-a'), adminB = await user('settings-admin-b'), student = await user('settings-student');
    expect((await service.from('organisations').insert([
      { id: orgA, name: 'Preference A', slug: `pref-a-${suffix}`, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString(), official_email: 'verified@example.test', contact_info: { external_reference: 'preserve' } },
      { id: orgB, name: 'Preference B', slug: `pref-b-${suffix}`, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString(), official_email: null, contact_info: {} },
    ])).error).toBeNull();
    expect((await service.from('organisation_settings').insert([{ organisation_id: orgA, notification_preferences: { unrelated_setting: 'preserve' } }, { organisation_id: orgB, notification_preferences: {} }])).error).toBeNull();
    expect((await service.from('organisation_memberships').insert([
      { organisation_id: orgA, user_id: adminA.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgB, user_id: adminB.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgA, user_id: student.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgB, user_id: student.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
    ])).error).toBeNull();
    expect((await service.from('categories').insert([{ organisation_id: orgA, code: 'PREF', name: 'Preference A' }, { organisation_id: orgB, code: 'PREF', name: 'Preference B' }])).error).toBeNull();
    const base = { p_organisation_id: orgA, p_name: 'Preference A', p_ticket_prefix: 'CF', p_ai_enabled: false, p_student_registration_policy: 'INVITATION_ONLY' };
    const extra = { contact_email: 'contact@example.test', contact_phone: '+91 555 0123', notify_status_updates: false, notify_assignment_updates: false };
    expect((await student.session.rpc('get_organisation_admin_settings_v3', { p_organisation_id: orgA })).error).not.toBeNull();
    expect((await adminB.session.rpc('get_organisation_admin_settings_v3', { p_organisation_id: orgA })).error).not.toBeNull();
    expect((await student.session.rpc('update_organisation_admin_settings_v3', { ...base, p_extra: extra })).error).not.toBeNull();
    expect((await adminB.session.rpc('update_organisation_admin_settings_v3', { ...base, p_extra: extra })).error).not.toBeNull();
    expect((await student.session.rpc('get_organisation_contact', { p_organisation_id: orgA })).data).toEqual([{ contact_email: 'verified@example.test', contact_phone: null }]);
    expect((await adminA.session.rpc('update_organisation_admin_settings_v3', { ...base, p_name: 'Should roll back', p_extra: { contact_email: 'bad email' } })).error).not.toBeNull();
    expect((await service.from('organisations').select('name').eq('id', orgA).single()).data?.name).toBe('Preference A');
    expect((await adminA.session.rpc('update_organisation_admin_settings_v3', { ...base, p_extra: { notify_status_updates: 'false' } })).error).not.toBeNull();
    expect((await adminA.session.rpc('update_organisation_admin_settings_v3', { ...base, p_extra: { unexpected: true } })).error).not.toBeNull();
    // Explicitly configuring the inherited email still changes its source and
    // must be audited even though the displayed value is initially identical.
    expect((await adminA.session.rpc('update_organisation_admin_settings_v3', { ...base, p_extra: { contact_email: 'verified@example.test' } })).error).toBeNull();
    const inheritedAudit = await service.from('organisation_settings_audit').select('old_settings,new_settings').eq('organisation_id', orgA);
    expect(inheritedAudit.data).toEqual([expect.objectContaining({ old_settings: expect.objectContaining({ contact_email_configured: false }), new_settings: expect.objectContaining({ contact_email_configured: true, contact_email_raw: 'verified@example.test' }) })]);
    expect((await adminA.session.rpc('update_organisation_admin_settings_v3', { ...base, p_extra: extra })).error).toBeNull();
    expect((await adminA.session.rpc('update_organisation_admin_settings_v3', { ...base, p_extra: {} })).error).toBeNull();
    expect((await adminA.session.rpc('get_organisation_admin_settings_v3', { p_organisation_id: orgA })).data).toEqual([expect.objectContaining({ contact_email: 'contact@example.test', contact_phone: '+91 555 0123', notify_status_updates: false, notify_assignment_updates: false })]);
    expect((await student.session.rpc('get_organisation_contact', { p_organisation_id: orgA })).data).toEqual([{ contact_email: 'contact@example.test', contact_phone: '+91 555 0123' }]);
    expect((await adminB.session.rpc('get_organisation_contact', { p_organisation_id: orgA })).error).not.toBeNull();
    expect((await adminB.session.rpc('get_organisation_admin_settings_v3', { p_organisation_id: orgB })).data).toEqual([expect.objectContaining({ notify_status_updates: true, notify_assignment_updates: true })]);
    expect((await service.from('organisations').select('contact_info').eq('id', orgA).single()).data?.contact_info).toEqual({ external_reference: 'preserve', email: 'contact@example.test', phone: '+91 555 0123' });
    expect((await service.from('organisations').select('official_email').eq('id', orgA).single()).data?.official_email).toBe('verified@example.test');
    expect((await service.from('organisation_settings').select('notification_preferences').eq('organisation_id', orgA).single()).data?.notification_preferences).toEqual({ unrelated_setting: 'preserve', issue_status_updates: false, assignment_updates: false });
    expect((await service.from('organisation_settings_audit').select('organisation_id').eq('organisation_id', orgA)).data).toHaveLength(2);
    expect((await adminB.session.from('organisation_settings_audit').select('id').eq('organisation_id', orgA)).data ?? []).toEqual([]);
    const baseB = { ...base, p_organisation_id: orgB, p_name: 'Preference B' };
    expect((await adminB.session.rpc('update_organisation_admin_settings_v3', { ...baseB, p_extra: { notify_status_updates: true } })).error).toBeNull();
    const defaultAudit = await service.from('organisation_settings_audit').select('old_settings,new_settings').eq('organisation_id', orgB);
    expect(defaultAudit.data).toEqual([expect.objectContaining({ old_settings: expect.objectContaining({ notify_status_configured: false, notify_status_updates: true }), new_settings: expect.objectContaining({ notify_status_configured: true, notify_status_raw: true, notify_status_updates: true }) })]);
    const issueFields = { reporter_id: student.id, title: 'Preference fixture', description: 'A local notification preference fixture.', category: 'PREF', building: 'Test block', floor: '1', room_or_area: '101' };
    const issueA = await student.session.from('issues').insert({ ...issueFields, organisation_id: orgA }).select('id').single();
    const issueB = await student.session.from('issues').insert({ ...issueFields, organisation_id: orgB }).select('id').single();
    expect(issueA.error).toBeNull(); expect(issueB.error).toBeNull();
    expect((await adminA.session.rpc('update_tenant_issue', { p_issue_id: issueA.data!.id, p_organisation_id: orgA, p_changes: { status: 'UNDER_REVIEW' } })).error).toBeNull();
    expect((await adminA.session.rpc('update_tenant_issue', { p_issue_id: issueA.data!.id, p_organisation_id: orgA, p_changes: { status: 'ASSIGNED', assigned_department: 'Electrical' } })).error).toBeNull();
    const notificationsA = await student.session.from('notifications').select('type,title').eq('issue_id', issueA.data!.id);
    expect(notificationsA.data).toEqual([{ type: 'SYSTEM', title: 'Report submitted' }]);
    const historyA = await student.session.from('issue_updates').select('update_type').eq('issue_id', issueA.data!.id);
    expect(historyA.data?.length).toBeGreaterThanOrEqual(4);
    expect((await service.from('notifications').insert({ organisation_id: orgA, user_id: student.id, issue_id: issueA.data!.id, title: 'Security notice fixture', message: 'An essential local fixture.', type: 'SYSTEM' })).error).toBeNull();
    const essential = await student.session.from('notifications').select('title').eq('issue_id', issueA.data!.id).eq('title', 'Security notice fixture');
    expect(essential.data).toEqual([{ title: 'Security notice fixture' }]);
    expect((await adminA.session.rpc('update_organisation_admin_settings_v3', { ...base, p_extra: { notify_status_updates: true } })).error).toBeNull();
    expect((await adminA.session.rpc('update_tenant_issue', { p_issue_id: issueA.data!.id, p_organisation_id: orgA, p_changes: { status: 'RESOLVED', resolution_notes: 'The issue was repaired.' } })).error).toBeNull();
    expect((await student.session.from('notifications').select('type').eq('issue_id', issueA.data!.id).eq('type', 'ISSUE_RESOLVED')).data).toEqual([{ type: 'ISSUE_RESOLVED' }]);
    expect((await student.session.rpc('emit_optional_issue_notification', { p_user_id: student.id, p_issue_id: issueA.data!.id, p_title: 'Forged', p_message: 'Forged', p_type: 'STATUS_UPDATE', p_event: 'STATUS' })).error).not.toBeNull();
    expect((await service.rpc('emit_optional_issue_notification', { p_user_id: student.id, p_issue_id: issueA.data!.id, p_title: 'Forged', p_message: 'Forged', p_type: 'STATUS_UPDATE', p_event: 'STATUS' })).error).not.toBeNull();
    // Malformed historical preference JSON must fail open to normal delivery,
    // not silently suppress notifications or abort the lifecycle transaction.
    expect((await service.from('organisation_settings').update({ notification_preferences: { issue_status_updates: 'legacy-value', assignment_updates: null } }).eq('organisation_id', orgB)).error).toBeNull();
    expect((await adminB.session.rpc('get_organisation_admin_settings_v3', { p_organisation_id: orgB })).data).toEqual([expect.objectContaining({ notify_status_updates: true, notify_assignment_updates: true })]);
    expect((await adminB.session.rpc('update_tenant_issue', { p_issue_id: issueB.data!.id, p_organisation_id: orgB, p_changes: { status: 'UNDER_REVIEW' } })).error).toBeNull();
    expect((await adminB.session.rpc('update_tenant_issue', { p_issue_id: issueB.data!.id, p_organisation_id: orgB, p_changes: { status: 'ASSIGNED', assigned_department: 'Electrical' } })).error).toBeNull();
    const notificationsB = await student.session.from('notifications').select('type').eq('issue_id', issueB.data!.id);
    expect((notificationsB.data ?? []).map(row => row.type).sort()).toEqual(['NEW_ASSIGNMENT', 'STATUS_UPDATE', 'SYSTEM']);
    expect((await adminA.session.rpc('update_organisation_admin_settings_v3', { ...base, p_extra: { contact_email: null } })).error).toBeNull();
    expect((await student.session.rpc('get_organisation_contact', { p_organisation_id: orgA })).data).toEqual([{ contact_email: null, contact_phone: '+91 555 0123' }]);
    expect((await service.from('organisations').select('official_email').eq('id', orgA).single()).data?.official_email).toBe('verified@example.test');
    expect((await service.from('organisations').update({ status: 'SUSPENDED' }).eq('id', orgA)).error).toBeNull();
    expect((await student.session.rpc('get_organisation_contact', { p_organisation_id: orgA })).error).not.toBeNull();
    expect((await adminA.session.rpc('get_organisation_admin_settings_v3', { p_organisation_id: orgA })).error).not.toBeNull();
    expect((await student.session.rpc('get_organisation_contact', { p_organisation_id: orgB })).error).toBeNull();
  }, 30000);
});
