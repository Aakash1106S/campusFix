import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (!['http://127.0.0.1:60321', 'http://127.0.0.1:62321', 'http://127.0.0.1:64321'].includes(url) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires a disposable local replay project.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, options);

describe('student membership request and approval', () => {
  it('requires explicit policy and administrator approval before tenant access', async () => {
    const suffix = randomUUID(), org = randomUUID(), slug = `join-${suffix}`, password = `Local-${randomUUID()}!`;
    async function makeUser(label: string) {
      const email = `${label}-${suffix}@example.test`;
      const result = await service.auth.admin.createUser({ email, password, email_confirm: true });
      expect(result.error).toBeNull();
      const session = createClient(url, process.env.ANON_KEY!, options);
      expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
      return { id: result.data.user!.id, session };
    }
    const administrator = await makeUser('join-admin'), student = await makeUser('join-student');
    expect((await service.from('organisations').insert({ id: org, name: 'Join Campus', slug, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('organisation_settings').insert({ organisation_id: org })).error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: org, user_id: administrator.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    const request = () => student.session.rpc('request_student_membership', { p_slug: slug, p_student_id: 'ST-123', p_department: 'Computing' });
    expect((await request()).data).toBe('RECEIVED');
    expect((await service.from('organisation_memberships').select('id').eq('organisation_id', org).eq('user_id', student.id)).data).toEqual([]);
    expect((await administrator.session.rpc('update_organisation_admin_settings_v2', { p_organisation_id: org, p_name: 'Join Campus', p_ticket_prefix: 'JOIN', p_ai_enabled: false, p_student_registration_policy: 'APPROVAL_REQUIRED' })).error).toBeNull();
    expect((await request()).data).toBe('RECEIVED');
    const pending = await service.from('organisation_memberships').select('status,role,student_id_number,department').eq('organisation_id', org).eq('user_id', student.id).single();
    expect(pending.data).toEqual({ status: 'PENDING', role: 'STUDENT', student_id_number: 'ST-123', department: 'Computing' });
    expect((await student.session.rpc('has_active_organisation_membership', { p_organisation_id: org })).data).toBe(false);
    expect((await student.session.rpc('update_organisation_membership', { p_organisation_id: org, p_user_id: student.id, p_status: 'ACTIVE' })).error).not.toBeNull();
    const listed = await administrator.session.rpc('list_organisation_members_v2', { p_organisation_id: org });
    expect(listed.data).toEqual(expect.arrayContaining([expect.objectContaining({ id: student.id, membership_status: 'PENDING' })]));
    expect((await administrator.session.rpc('update_organisation_membership', { p_organisation_id: org, p_user_id: student.id, p_status: 'ACTIVE' })).error).toBeNull();
    expect((await student.session.rpc('has_active_organisation_membership', { p_organisation_id: org })).data).toBe(true);
    expect((await request()).data).toBe('RECEIVED');
    expect((await service.from('organisation_memberships').select('status,joined_at').eq('organisation_id', org).eq('user_id', student.id).single()).data).toMatchObject({ status: 'ACTIVE', joined_at: expect.any(String) });
    expect((await request()).data).toBe('RECEIVED');
    expect((await request()).data).toBe('RECEIVED');
    expect((await request()).data).toBe('RATE_LIMITED');
  }, 30000);
});
