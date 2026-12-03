import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.API_URL ?? '';
const serviceKey = process.env.SERVICE_ROLE_KEY ?? '';
const anonKey = process.env.ANON_KEY ?? '';
const parsed = new URL(url);
if (parsed.hostname !== '127.0.0.1' || parsed.port !== '59321' || !serviceKey || !anonKey) {
  throw new Error('Phase 3 fixture tests require the explicitly isolated 127.0.0.1:59321 project.');
}
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, serviceKey, options);
const anonymous = createClient(url, anonKey, options);
const organisationId = 'cf000000-0000-4000-8000-000000000001';

describe('Phase 3 backfilled fixture through PostgREST', () => {
  it('preserves issue identity and private attachment references', async () => {
    const result = await service.from('issues').select('id,organisation_id,ticket_number,photo_urls')
      .eq('id', '30000000-0000-4000-8000-000000000101').single();
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ organisation_id: organisationId, photo_urls: ['issues/30000000-0000-4000-8000-000000000101/fixture.jpg'] });
    expect(result.data?.ticket_number).toMatch(/^CF-\d{4}-0001$/);
  });
  it('maps the verified admin and denies anonymous membership reads', async () => {
    const membership = await service.from('organisation_memberships').select('role,status')
      .eq('organisation_id', organisationId).eq('user_id', '30000000-0000-4000-8000-000000000002').single();
    expect(membership.error).toBeNull();
    expect(membership.data).toEqual({ role: 'ORG_ADMIN', status: 'ACTIVE' });
    const denied = await anonymous.from('organisation_memberships').select('id').limit(1);
    expect(denied.error?.code).toBe('42501');
  });
});
