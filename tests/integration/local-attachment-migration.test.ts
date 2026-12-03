import { randomUUID } from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (url !== 'http://127.0.0.1:60321' || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires disposable 60321 local project.');
const service = createClient(url, process.env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

describe('local legacy attachment copy and rollback', () => {
  it('verifies bytes before switching references and retains both copies', async () => {
    const suffix = randomUUID(), org = randomUUID(), email = `storage-${suffix}@example.test`, password = `Local-${randomUUID()}!`;
    const user = await service.auth.admin.createUser({ email, password, email_confirm: true });
    expect(user.error).toBeNull();
    expect((await service.from('organisations').insert({ id: org, name: 'Storage test', slug: `storage-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('organisation_settings').insert({ organisation_id: org })).error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: org, user_id: user.data.user!.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('categories').insert({ organisation_id: org, code: 'STORAGE', name: 'Storage' })).error).toBeNull();
    const session = createClient(url, process.env.ANON_KEY!, { auth: { persistSession: false } });
    expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
    const issue = await session.from('issues').insert({ organisation_id: org, reporter_id: user.data.user!.id, title: 'Legacy attachment', description: 'A local legacy attachment test.', category: 'STORAGE', building: 'Test Block', floor: '1', room_or_area: '101' }).select().single();
    expect(issue.error).toBeNull();
    const oldPath = `issues/${issue.data!.id}/old.jpg`, newPath = `organisations/${org}/issues/${issue.data!.id}/old.jpg`;
    const bytes = new Uint8Array([255, 216, 255, 217]);
    expect((await service.storage.from('issue-attachments').upload(oldPath, new Blob([bytes], { type: 'image/jpeg' }))).error).toBeNull();
    expect((await service.from('issues').update({ photo_urls: [oldPath] }).eq('id', issue.data!.id)).error).toBeNull();
    const manifest = `/tmp/campusfix-attachment-manifest-${suffix}.json`;
    const run = (mode: string) => execFileSync('node', ['scripts/migrate-local-issue-attachments.mjs', mode, issue.data!.id, manifest], { env: process.env, encoding: 'utf8' });
    expect(run('copy')).toContain('Verified and migrated 1 local objects');
    expect((await service.from('issues').select('photo_urls').eq('id', issue.data!.id).single()).data?.photo_urls).toEqual([newPath]);
    expect((await service.storage.from('issue-attachments').download(oldPath)).error).toBeNull();
    expect((await service.storage.from('issue-attachments').download(newPath)).error).toBeNull();
    expect(run('rollback')).toContain('references rolled back');
    const productionManifest = `/tmp/campusfix-attachment-verified-${suffix}.json`;
    const toolEnv = { ...process.env, CAMPUSFIX_MIGRATION_SUPABASE_URL: url, CAMPUSFIX_MIGRATION_SERVICE_KEY: process.env.SERVICE_ROLE_KEY!, CAMPUSFIX_MIGRATION_CONFIRM_TARGET: url };
    const tool = (mode: string) => execFileSync('node', ['scripts/migrate-issue-attachments.mjs', mode, issue.data!.id, productionManifest], { env: toolEnv, encoding: 'utf8' });
    expect(tool('inventory')).toContain('no remote data changed');
    expect((await service.from('issues').select('photo_urls').eq('id', issue.data!.id).single()).data?.photo_urls).toEqual([oldPath]);
    expect(() => execFileSync('node', ['scripts/migrate-issue-attachments.mjs', 'apply', issue.data!.id, productionManifest], { env: { ...toolEnv, CAMPUSFIX_MIGRATION_CONFIRM_TARGET: 'https://different.example' }, stdio: 'ignore' })).toThrow();
    const originalManifest = readFileSync(productionManifest, 'utf8');
    const changedManifest = JSON.parse(originalManifest);
    changedManifest.objects[0].sha256 = '0'.repeat(64);
    writeFileSync(productionManifest, JSON.stringify(changedManifest));
    expect(() => execFileSync('node', ['scripts/migrate-issue-attachments.mjs', 'apply', issue.data!.id, productionManifest], { env: toolEnv, stdio: 'ignore' })).toThrow();
    writeFileSync(productionManifest, originalManifest);
    expect(tool('apply')).toContain('apply complete');
    expect(tool('apply')).toContain('already complete');
    expect((await service.from('issues').select('photo_urls').eq('id', issue.data!.id).single()).data?.photo_urls).toEqual([newPath]);
    expect(tool('rollback')).toContain('rollback complete');
    expect(tool('rollback')).toContain('already complete');
    expect((await service.from('issues').select('photo_urls').eq('id', issue.data!.id).single()).data?.photo_urls).toEqual([oldPath]);
    expect((await service.storage.from('issue-attachments').download(newPath)).error).toBeNull();

    // A previously copied object simulates interruption before the reference swap.
    const runAsync = promisify(execFile);
    const simultaneous = await Promise.allSettled([1, 2].map(() => runAsync('node', ['scripts/migrate-issue-attachments.mjs', 'apply', issue.data!.id, productionManifest], { env: toolEnv })));
    expect(simultaneous.some(result => result.status === 'fulfilled')).toBe(true);
    expect((await service.from('issues').select('photo_urls').eq('id', issue.data!.id).single()).data?.photo_urls).toEqual([newPath]);
    expect(tool('rollback')).toContain('rollback complete');

    // A changed source or a conflicting existing destination must fail before the swap.
    expect((await service.storage.from('issue-attachments').upload(newPath, new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), { upsert: true })).error).toBeNull();
    expect(() => execFileSync('node', ['scripts/migrate-issue-attachments.mjs', 'apply', issue.data!.id, productionManifest], { env: toolEnv, stdio: 'ignore' })).toThrow();
    expect((await service.from('issues').select('photo_urls').eq('id', issue.data!.id).single()).data?.photo_urls).toEqual([oldPath]);
    expect((await service.storage.from('issue-attachments').upload(newPath, new Blob([bytes], { type: 'image/jpeg' }), { upsert: true })).error).toBeNull();
    expect((await service.storage.from('issue-attachments').upload(oldPath, new Blob([new Uint8Array([4, 5, 6])], { type: 'image/jpeg' }), { upsert: true })).error).toBeNull();
    expect(() => execFileSync('node', ['scripts/migrate-issue-attachments.mjs', 'apply', issue.data!.id, productionManifest], { env: toolEnv, stdio: 'ignore' })).toThrow();
    expect((await service.from('issues').select('photo_urls').eq('id', issue.data!.id).single()).data?.photo_urls).toEqual([oldPath]);
    expect((await service.storage.from('issue-attachments').upload(oldPath, new Blob([bytes], { type: 'image/jpeg' }), { upsert: true })).error).toBeNull();

    // A stale inventory cannot overwrite a concurrent attachment change.
    expect((await service.from('issues').update({ photo_urls: [] }).eq('id', issue.data!.id)).error).toBeNull();
    expect(() => execFileSync('node', ['scripts/migrate-issue-attachments.mjs', 'apply', issue.data!.id, productionManifest], { env: toolEnv, stdio: 'ignore' })).toThrow();
    expect((await service.from('issues').select('photo_urls').eq('id', issue.data!.id).single()).data?.photo_urls).toEqual([]);
    expect((await service.from('issues').update({ photo_urls: [oldPath] }).eq('id', issue.data!.id)).error).toBeNull();
    expect(tool('apply')).toContain('apply complete');
    expect(tool('rollback')).toContain('rollback complete');
    expect((await service.storage.from('issue-attachments').download(oldPath)).error).toBeNull();
    expect((await service.storage.from('issue-attachments').download(newPath)).error).toBeNull();
  }, 120000);
});
