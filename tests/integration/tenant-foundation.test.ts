import { beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const url = process.env.API_URL ?? '';
const anonKey = process.env.ANON_KEY ?? '';
const serviceKey = process.env.SERVICE_ROLE_KEY ?? '';
const tables = ['organisations', 'organisation_memberships', 'platform_owners', 'organisation_settings', 'organisation_applications', 'organisation_admin_invitations'] as const;
let anon: SupabaseClient;
let student: SupabaseClient;
let administrator: SupabaseClient;
let service: SupabaseClient;
let organisationId: string;
let studentId: string;
let administratorId: string;
let applicationId: string;

beforeAll(async () => {
  const parsed = new URL(url);
  if (parsed.hostname !== '127.0.0.1' || !['55321', '56321', '57321', '58321', '59321', '60321'].includes(parsed.port) || !anonKey || !serviceKey) {
    throw new Error('Tenant tests require a designated isolated local Supabase API.');
  }
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  service = createClient(url, serviceKey, options);
  anon = createClient(url, anonKey, options);
  const id = randomUUID();
  const password = `Test-${randomUUID()}!`;
  const signIn = async (label: string) => {
    const email = `${label}-${id}@example.test`;
    const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) throw created.error ?? new Error('User creation failed');
    const session = createClient(url, anonKey, options);
    const login = await session.auth.signInWithPassword({ email, password });
    if (login.error) throw login.error;
    return { client: session, id: created.data.user.id };
  };
  const a = await signIn('student');
  const b = await signIn('administrator');
  student = a.client;
  administrator = b.client;
  studentId = a.id;
  administratorId = b.id;
  const org = await service.from('organisations').insert({ name: 'Test organisation', slug: `test-${id}`, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString() }).select('id').single();
  if (org.error || !org.data) throw org.error ?? new Error('Organisation creation failed');
  organisationId = org.data.id;
  const membership = await service.from('organisation_memberships').insert({ organisation_id: organisationId, user_id: b.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() });
  if (membership.error) throw membership.error;
  const application = await service.from('organisation_applications').insert({ organisation_details: {}, applicant_email: `applicant-${id}@example.test`, proposed_admin_email: `admin-${id}@example.test` }).select('id').single();
  if (application.error || !application.data) throw application.error ?? new Error('Application creation failed');
  applicationId = application.data.id;
});

describe('tenant tables deny browser roles', () => {
  for (const table of tables) {
    for (const actor of ['anonymous', 'student', 'organisation administrator'] as const) {
      it(`${actor} cannot read or mutate ${table}`, async () => {
        const client = actor === 'anonymous' ? anon : actor === 'student' ? student : administrator;
        const key = table === 'platform_owners' ? 'user_id' : table === 'organisation_settings' ? 'organisation_id' : 'id';
        const operations = await Promise.all([
          client.from(table).select('*').limit(1),
          client.from(table).insert({}),
          client.from(table).update({}).eq(key, organisationId),
          client.from(table).delete().eq(key, organisationId),
        ]);
        for (const result of operations) expect(result.error?.code).toBe('42501');
      });
    }
  }

  for (const actor of ['student', 'organisation administrator'] as const) {
    it(`${actor} cannot escalate membership, approve applications or create platform owners`, async () => {
      const client = actor === 'student' ? student : administrator;
      const operations = await Promise.all([
        client.from('organisations').update({ status: 'SUSPENDED' }).eq('id', organisationId),
        client.from('organisation_memberships').insert({ organisation_id: organisationId, user_id: studentId, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() }),
        client.from('organisation_memberships').update({ role: 'ORG_ADMIN' }).eq('user_id', studentId),
        client.from('platform_owners').insert({ user_id: studentId }),
        client.from('platform_owners').update({ granted_by: studentId }).eq('user_id', administratorId),
        client.from('organisation_applications').update({ status: 'APPROVED' }).eq('id', applicationId),
        client.from('organisation_applications').update({ status: 'REJECTED', rejection_reason: 'Denied' }).eq('id', applicationId),
      ]);
      for (const result of operations) expect(result.error?.code).toBe('42501');
      const [member, owner, application, organisation] = await Promise.all([
        service.from('organisation_memberships').select('id').eq('organisation_id', organisationId).eq('user_id', studentId),
        service.from('platform_owners').select('user_id').eq('user_id', studentId),
        service.from('organisation_applications').select('status').eq('id', applicationId).single(),
        service.from('organisations').select('status').eq('id', organisationId).single(),
      ]);
      expect(member.data).toEqual([]);
      expect(owner.data).toEqual([]);
      expect(application.data?.status).toBe('PENDING');
      expect(organisation.data?.status).toBe('ACTIVE');
    });
  }
});
