import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
const parsed = new URL(url);
if (parsed.hostname !== '127.0.0.1' || !['60321', '63321', '64321'].includes(parsed.port) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires a disposable local replay project.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, options);

describe('organisation membership management', () => {
  it('isolates membership state and serializes administrator demotions', async () => {
    const suffix = randomUUID(), orgA = randomUUID(), orgB = randomUUID(), password = `Local-${randomUUID()}!`;
    async function user(label: string) {
      const email = `${label}-${suffix}@example.test`;
      const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
      expect(created.error).toBeNull();
      const session = createClient(url, process.env.ANON_KEY!, options);
      expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
      return { id: created.data.user!.id, session };
    }
    const first = await user('membership-admin-a'), second = await user('membership-admin-b'), student = await user('membership-student');
    expect((await service.from('organisations').insert([
      { id: orgA, name: 'Membership A', slug: `member-a-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
      { id: orgB, name: 'Membership B', slug: `member-b-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
    ])).error).toBeNull();
    expect((await service.from('organisation_memberships').insert([
      { organisation_id: orgA, user_id: first.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgA, user_id: second.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgA, user_id: student.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgB, user_id: student.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
    ])).error).toBeNull();
    const list = await first.session.rpc('list_organisation_members', { p_organisation_id: orgA });
    expect(list.error).toBeNull();
    expect(list.data).toHaveLength(3);
    expect((await student.session.rpc('list_organisation_members', { p_organisation_id: orgA })).error).not.toBeNull();
    expect((await first.session.rpc('list_organisation_members', { p_organisation_id: orgB })).error).not.toBeNull();
    expect((await first.session.rpc('update_organisation_membership', { p_organisation_id: orgB, p_user_id: student.id, p_status: 'SUSPENDED' })).error).not.toBeNull();
    expect((await first.session.rpc('update_organisation_membership', { p_organisation_id: orgA, p_user_id: student.id, p_role: 'ORG_ADMIN' })).error).not.toBeNull();
    expect((await first.session.rpc('update_organisation_membership', { p_organisation_id: orgA, p_user_id: first.id, p_status: 'SUSPENDED' })).error).not.toBeNull();
    expect((await first.session.rpc('update_organisation_membership', { p_organisation_id: orgA, p_user_id: student.id, p_status: 'SUSPENDED' })).error).toBeNull();
    expect((await student.session.rpc('has_active_organisation_membership', { p_organisation_id: orgA })).data).toBe(false);
    expect((await student.session.rpc('has_active_organisation_membership', { p_organisation_id: orgB })).data).toBe(true);
    expect((await student.session.rpc('update_own_organisation_profile', { p_organisation_id: orgA, p_full_name: 'Student Fixture', p_phone_number: null, p_student_id_number: 'A-001', p_department: 'A' })).error).not.toBeNull();
    expect((await student.session.rpc('update_own_organisation_profile', { p_organisation_id: orgB, p_full_name: 'Student Fixture', p_phone_number: null, p_student_id_number: 'B-001', p_department: 'B' })).error).toBeNull();
    expect((await student.session.rpc('get_own_organisation_profile', { p_organisation_id: orgB })).data).toEqual([expect.objectContaining({ student_id_number: 'B-001', department: 'B' })]);
    expect((await service.from('organisation_memberships').select('student_id_number,department').eq('organisation_id', orgA).eq('user_id', student.id).single()).data).toEqual({ student_id_number: null, department: null });
    expect((await service.from('profiles').select('student_id_number,department').eq('id', student.id).single()).data).toEqual({ student_id_number: null, department: null });
    expect((await student.session.from('profiles').update({ student_id_number: 'forged' }).eq('id', student.id)).error).not.toBeNull();
    expect((await first.session.from('profiles').select('student_id_number,department').eq('id', student.id)).error).not.toBeNull();
    expect((await student.session.rpc('get_organisation_member_details', { p_organisation_id: orgB, p_user_id: student.id })).error).not.toBeNull();
    expect((await first.session.rpc('get_organisation_member_details', { p_organisation_id: orgB, p_user_id: student.id })).error).not.toBeNull();
    expect((await first.session.rpc('get_organisation_member_details', { p_organisation_id: orgA, p_user_id: student.id })).data).toEqual([{ student_id_number: null, department: null }]);
    const results = await Promise.all([
      first.session.rpc('update_organisation_membership', { p_organisation_id: orgA, p_user_id: second.id, p_role: 'STUDENT' }),
      second.session.rpc('update_organisation_membership', { p_organisation_id: orgA, p_user_id: first.id, p_role: 'STUDENT' }),
    ]);
    expect(results.filter(result => result.error === null)).toHaveLength(1);
    const admins = await service.from('organisation_memberships').select('user_id').eq('organisation_id', orgA).eq('role', 'ORG_ADMIN').eq('status', 'ACTIVE');
    expect(admins.data).toHaveLength(1);
    const audit = await service.from('organisation_membership_audit').select('target_id,organisation_id').eq('organisation_id', orgA);
    expect(audit.data).toHaveLength(2);
  }, 30000);
});
