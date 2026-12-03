import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (url !== 'http://127.0.0.1:60321' || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires disposable 60321 local project.');
const service = createClient(url, process.env.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const diagnostic = readFileSync('supabase/diagnostics/attachment_inventory.sql', 'utf8');

function runInventory() {
  const ports = execFileSync('docker', ['port', 'supabase_db_CampusFixStabInventory', '5432/tcp'], { encoding: 'utf8' });
  if (!ports.includes(':60322')) throw new Error('Unexpected local database target.');
  return execFileSync('docker', ['exec', '-i', 'supabase_db_CampusFixStabInventory', 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-A', '-t', '-F', '\t'], { input: diagnostic, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

describe('complete read-only attachment metadata inventory', () => {
  it('accounts for live, audit, archived, missing, ambiguous and unreferenced objects and rejects malformed archives', async () => {
    // Confirm the target before creating any disposable fixture.
    const ports = execFileSync('docker', ['port', 'supabase_db_CampusFixStabInventory', '5432/tcp'], { encoding: 'utf8' });
    expect(ports).toContain(':60322');
    const suffix = randomUUID(), org = randomUUID(), password = `Local-${randomUUID()}!`;
    const created = await service.auth.admin.createUser({ email: `inventory-${suffix}@example.test`, password, email_confirm: true });
    expect(created.error).toBeNull();
    const userId = created.data.user!.id;
    expect((await service.from('organisations').insert({ id: org, name: 'Inventory test', slug: `inventory-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('organisation_settings').insert({ organisation_id: org })).error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: org, user_id: userId, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('categories').insert({ organisation_id: org, code: 'INVENTORY', name: 'Inventory' })).error).toBeNull();
    const session = createClient(url, process.env.ANON_KEY!, { auth: { persistSession: false } });
    expect((await session.auth.signInWithPassword({ email: `inventory-${suffix}@example.test`, password })).error).toBeNull();
    async function createIssue(label: string) {
      const result = await session.from('issues').insert({ organisation_id: org, reporter_id: userId, title: `Inventory ${label}`, description: 'A disposable inventory fixture.', category: 'INVENTORY', building: 'Inventory block', floor: '1', room_or_area: label }).select('id').single();
      expect(result.error).toBeNull(); return result.data!.id;
    }
    const first = await createIssue('first'), second = await createIssue('second'), archivedId = randomUUID();
    const live = `issues/${first}/live.jpg`, shared = `issues/${first}/shared.jpg`, missing = `issues/${first}/missing.jpg`, archived = `issues/${archivedId}/archived.jpg`, archiveAudit = `issues/${archivedId}/audit.jpg`, unreferenced = `issues/${randomUUID()}/unreferenced.jpg`;
    const bucket = service.storage.from('issue-attachments'), bytes = new Uint8Array([255, 216, 255, 217]);
    for (const path of [live, shared, archived, archiveAudit, unreferenced]) expect((await bucket.upload(path, new Blob([bytes], { type: 'image/jpeg' }))).error).toBeNull();
    expect((await service.from('issues').update({ photo_urls: [live] }).eq('id', first)).error).toBeNull();
    for (const [id, paths] of [[first, [shared, missing]], [second, [shared]]] as const) {
      expect((await service.from('issue_updates').insert({ issue_id: id, organisation_id: org, author_id: userId, update_type: 'NOTE', comment: 'Inventory fixture', attachment_urls: paths, actor_context: 'USER' })).error).toBeNull();
    }
    const archive = { original_issue_id: archivedId, reporter_id: userId, issue_snapshot: { id: archivedId, photo_urls: [archived], resolution_photo_urls: [] }, audit_snapshot: [{ issue_id: archivedId, attachment_urls: [archiveAudit] }], deletion_context: 'SYSTEM_SERVICE' };
    const inserted = await service.from('retained_issue_archives').insert(archive).select('id').single();
    expect(inserted.error).toBeNull();
    const rows = runInventory().split('\n').map(line => line.split('\t'));
    const row = (path: string) => { const found = rows.find(item => item[1] === path); expect(found).toBeDefined(); return found!; };
    expect(row(live)[2]).toBe('t');
    expect(row(missing)[2]).toBe('f');
    expect(row(shared)[5]).toBe('t'); // referenced by multiple issues
    expect(row(shared)[7]).toBe('t'); // second reference has a mismatched issue path
    expect(row(archived)[6]).toBe('t'); // historical organisation is not guessed
    expect(row(archiveAudit)[13]).toContain('archived_issue_update');
    expect(row(unreferenced)[8]).toBe('t'); // review only, not deletion permission
    const malformed = await service.from('retained_issue_archives').insert({ original_issue_id: randomUUID(), issue_snapshot: {}, audit_snapshot: [], deletion_context: 'SYSTEM_SERVICE' });
    expect(malformed.error).toBeNull();
    expect(() => runInventory()).toThrow();
  }, 120000);
});
