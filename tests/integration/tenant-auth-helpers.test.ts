import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = process.env.API_URL ?? '';
const anonKey = process.env.ANON_KEY ?? '';
const serviceKey = process.env.SERVICE_ROLE_KEY ?? '';
const parsed = new URL(url);
if (parsed.hostname !== '127.0.0.1' || parsed.port !== '58321' || !anonKey || !serviceKey) {
  throw new Error('This test requires the isolated local Supabase project at 127.0.0.1:58321.');
}
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, serviceKey, options);

describe('tenant authorization helpers with real Auth sessions', () => {
  it('uses the membership for each organisation and denies a globally banned identity', async () => {
    const suffix = randomUUID();
    const email = `helper-${suffix}@example.test`;
    const password = `Temporary-${randomUUID()}!`;
    const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
    expect(created.error).toBeNull();
    const userId = created.data.user!.id;
    const orgA = randomUUID();
    const orgB = randomUUID();
    const inserted = await service.from('organisations').insert([
      { id: orgA, name: 'Local A', slug: `helper-a-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
      { id: orgB, name: 'Local B', slug: `helper-b-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
    ]);
    expect(inserted.error).toBeNull();
    const members = await service.from('organisation_memberships').insert([
      { organisation_id: orgA, user_id: userId, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgB, user_id: userId, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
    ]);
    expect(members.error).toBeNull();
    const session = createClient(url, anonKey, options);
    expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
    const selector = await session.rpc('current_user_organisations');
    expect(selector.error).toBeNull();
    expect(selector.data).toHaveLength(2);
    expect(selector.data).toEqual(expect.arrayContaining([
      expect.objectContaining({ organisation_id: orgA, membership_role: 'ORG_ADMIN' }),
      expect.objectContaining({ organisation_id: orgB, membership_role: 'STUDENT' }),
    ]));
    const anonymous = createClient(url, anonKey, options);
    expect((await anonymous.rpc('current_user_organisations')).error?.code).toBe('42501');
    expect((await session.rpc('is_organisation_admin', { p_organisation_id: orgA })).data).toBe(true);
    expect((await session.rpc('has_active_organisation_membership', { p_organisation_id: orgB })).data).toBe(true);
    expect((await session.rpc('is_organisation_admin', { p_organisation_id: orgB })).data).toBe(false);
    expect((await session.rpc('is_platform_owner')).data).toBe(false);
    expect((await service.from('platform_owners').insert({ user_id: userId })).error).toBeNull();
    expect((await session.rpc('is_platform_owner')).data).toBe(true);
    expect((await session.rpc('is_organisation_admin', { p_organisation_id: orgB })).data).toBe(false);
    const suspended = await service.from('organisation_memberships').update({ status: 'SUSPENDED' }).eq('organisation_id', orgA).eq('user_id', userId);
    expect(suspended.error).toBeNull();
    expect((await session.rpc('has_active_organisation_membership', { p_organisation_id: orgA })).data).toBe(false);
    expect((await session.rpc('has_active_organisation_membership', { p_organisation_id: orgB })).data).toBe(true);
    expect((await service.auth.admin.updateUserById(userId, { ban_duration: '1h' })).error).toBeNull();
    expect((await session.rpc('has_active_organisation_membership', { p_organisation_id: orgB })).data).toBe(false);
    expect((await session.rpc('current_user_organisations')).data).toEqual([]);
    expect((await session.rpc('is_platform_owner')).data).toBe(false);
  });
});
