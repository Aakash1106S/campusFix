import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (!['http://127.0.0.1:64321', 'http://127.0.0.1:57321', 'http://127.0.0.1:60321'].includes(url) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires a disposable clean local project.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, options);

describe('one-time local platform owner bootstrap', () => {
  it('requires trusted service and serializes competing bootstrap requests', async () => {
    const suffix = randomUUID(), password = `Local-${randomUUID()}!`;
    const first = await service.auth.admin.createUser({ email: `owner-one-${suffix}@example.test`, password, email_confirm: true });
    const second = await service.auth.admin.createUser({ email: `owner-two-${suffix}@example.test`, password, email_confirm: true });
    expect(first.error).toBeNull(); expect(second.error).toBeNull();
    const anon = createClient(url, process.env.ANON_KEY!, options);
    expect((await anon.rpc('bootstrap_platform_owner', { p_user_id: first.data.user!.id })).error).not.toBeNull();
    const results = await Promise.all([
      service.rpc('bootstrap_platform_owner', { p_user_id: first.data.user!.id }),
      service.rpc('bootstrap_platform_owner', { p_user_id: second.data.user!.id }),
    ]);
    expect(results.every(result => result.error === null)).toBe(true);
    expect(results.map(result => result.data).sort()).toEqual([false, true]);
    expect((await service.from('platform_owners').select('user_id')).data).toHaveLength(1);
    expect((await service.from('platform_security_events').select('event').eq('event', 'OWNER_BOOTSTRAPPED')).data).toHaveLength(1);
    expect((await service.from('profiles').select('role').eq('id', first.data.user!.id).single()).data?.role).toBe('STUDENT');
  });
});
