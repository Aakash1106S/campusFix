import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (!['http://127.0.0.1:64321', 'http://127.0.0.1:60321'].includes(url) || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires a disposable clean local project.');
const service = createClient(url, process.env.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

describe('local platform owner operator bootstrap', () => {
  it('is dry-run by default and permits exactly one execution', async () => {
    const user = await service.auth.admin.createUser({ email: `owner-operator-${randomUUID()}@example.test`, password: `Local-${randomUUID()}!`, email_confirm: true });
    expect(user.error).toBeNull();
    const id = user.data.user!.id;
    const run = (...flags: string[]) => execFileSync('node', ['scripts/bootstrap-local-platform-owner.mjs', id, ...flags], { env: process.env, encoding: 'utf8' });
    expect(run()).toContain('Verified a disposable local account');
    expect((await service.from('platform_owners').select('user_id')).data).toHaveLength(0);
    expect(run('--execute')).toContain('bootstrapped');
    expect((await service.from('platform_owners').select('user_id')).data).toEqual([{ user_id: id }]);
    expect(() => execFileSync('node', ['scripts/bootstrap-local-platform-owner.mjs', id, '--execute'], { env: process.env, stdio: 'ignore' })).toThrow();
  }, 30000);
});
