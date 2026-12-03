import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (!['http://127.0.0.1:60321', 'http://127.0.0.1:62321', 'http://127.0.0.1:64321'].includes(url) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires a disposable local replay project.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, options);

describe('tenant settings', () => {
  it('restricts settings and applies the prefix and AI preference only to the authorised organisation', async () => {
    const suffix = randomUUID(), orgA = randomUUID(), orgB = randomUUID(), password = `Local-${randomUUID()}!`;
    const email = `settings-${suffix}@example.test`;
    const user = await service.auth.admin.createUser({ email, password, email_confirm: true });
    expect(user.error).toBeNull();
    expect((await service.from('organisations').insert([
      { id: orgA, name: 'Settings A', slug: `settings-a-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
      { id: orgB, name: 'Settings B', slug: `settings-b-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
    ])).error).toBeNull();
    expect((await service.from('organisation_settings').insert([{ organisation_id: orgA }, { organisation_id: orgB }])).error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: orgA, user_id: user.data.user!.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('categories').insert({ organisation_id: orgA, code: 'SETTING', name: 'Setting' })).error).toBeNull();
    expect((await service.from('campus_locations').insert([
      { organisation_id: orgA, zone: 'Main', building: 'Shared Block', floor: '1', room_or_area: '101' },
      { organisation_id: orgB, zone: 'Main', building: 'Shared Block', floor: '1', room_or_area: '101' },
    ])).error).toBeNull();
    const session = createClient(url, process.env.ANON_KEY!, options);
    expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
    const locations = await session.from('campus_locations').select('organisation_id').eq('building', 'Shared Block');
    expect(locations.data).toEqual([{ organisation_id: orgA }]);
    expect((await session.from('campus_locations').insert({ organisation_id: orgB, zone: 'Main', building: 'Other Block', floor: '1', room_or_area: '101' })).error).not.toBeNull();
    expect((await session.rpc('organisation_ai_enabled', { p_organisation_id: orgA })).data).toBe(false);
    expect((await session.rpc('update_organisation_admin_settings', { p_organisation_id: orgB, p_name: 'Unrelated', p_ticket_prefix: 'BAD', p_ai_enabled: true })).error).not.toBeNull();
    expect((await session.rpc('update_organisation_admin_settings', { p_organisation_id: orgA, p_name: 'Renamed A', p_ticket_prefix: 'BAD-PREFIX', p_ai_enabled: true })).error).not.toBeNull();
    expect((await session.rpc('update_organisation_admin_settings', { p_organisation_id: orgA, p_name: 'Renamed A', p_ticket_prefix: 'TEST', p_ai_enabled: true })).error).toBeNull();
    expect((await session.rpc('organisation_ai_enabled', { p_organisation_id: orgA })).data).toBe(true);
    const created = await session.from('issues').insert({ organisation_id: orgA, reporter_id: user.data.user!.id, title: 'Settings issue', description: 'A tenant settings test issue.', category: 'SETTING', building: 'Test Block', floor: '1', room_or_area: '101' }).select('ticket_number').single();
    expect(created.error).toBeNull();
    expect(created.data?.ticket_number).toMatch(/^TEST-\d{4}-0001$/);
    expect((await service.from('organisation_settings_audit').select('organisation_id').eq('organisation_id', orgA)).data).toHaveLength(1);
    expect((await service.from('organisations').select('name').eq('id', orgB).single()).data?.name).toBe('Settings B');
  });
});
