import { randomUUID } from 'node:crypto';
import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

// The container name is supplied by the guarded local replay runner. Check the
// database mapping before creating any fixture; never accept a hosted target.
const url = process.env.API_URL ?? '';
const container = process.env.LOCAL_AI_TEST_DB_CONTAINER ?? '';
if (url !== 'http://127.0.0.1:57321' || !/^supabase_db_CampusFix[A-Za-z0-9_]+$/.test(container) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) {
  throw new Error('Requires the named disposable local 57321/57322 replay project.');
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, opts);

function psql(applicationName: string) {
  return spawn('docker', ['exec', '-i', '-e', `PGAPPNAME=${applicationName}`, container, 'psql', '-XqAt', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'pipe', 'pipe'] });
}
function completed(child: ChildProcessWithoutNullStreams): Promise<number | null> {
  return new Promise(resolve => child.once('close', resolve));
}
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe('AI authorisation transaction locks', () => {
  it('serialises consent revocation after an authorised AI transaction and rejects later work', async () => {
    const port = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8' });
    if (!/(?:^|:)57322(?:\s|$)/m.test(port)) throw new Error('Unexpected database container or port');
    const gateway = `supabase_kong_${container.slice('supabase_db_'.length)}`;
    const apiPort = execFileSync('docker', ['port', gateway, '8000/tcp'], { encoding: 'utf8' });
    if (!/(?:^|:)57321(?:\s|$)/m.test(apiPort)) throw new Error('Unexpected API container or port');
    const suffix = randomUUID(), organisation = randomUUID(), password = `Local-${randomUUID()}!`, email = `ai-lock-${suffix}@example.test`;
    const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
    expect(created.error).toBeNull();
    const session = createClient(url, process.env.ANON_KEY!, opts);
    expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect((await service.from('organisations').insert({ id: organisation, name: 'AI lock test', slug: `ai-lock-${suffix}`, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('organisation_settings').insert({ organisation_id: organisation, ai_enabled: true })).error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: organisation, user_id: created.data.user!.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('categories').insert({ organisation_id: organisation, code: 'AI_LOCK', name: 'AI lock' })).error).toBeNull();
    const issue = await session.from('issues').insert({ organisation_id: organisation, reporter_id: created.data.user!.id, title: 'AI lock fixture', description: 'A disposable lock verification fixture.', category: 'AI_LOCK', building: 'Test block', floor: '1', room_or_area: '101' }).select('id').single();
    expect(issue.error).toBeNull();
    const scope = { p_organisation_id: organisation, p_issue_id: issue.data!.id, p_actor_id: created.data.user!.id };
    const appName = `campusfix_ai_revoke_${suffix.replaceAll('-', '')}`;
    const readerName = `campusfix_ai_lock_${suffix.replaceAll('-', '')}`;
    const reader = psql(readerName);
    const writer = psql(appName);
    const readerExit = completed(reader), writerExit = completed(writer);
    let readerOutput = '';
    reader.stdout.on('data', (chunk: Buffer) => { readerOutput += chunk.toString(); });
    try {
      reader.stdin.write(`BEGIN;\nSET LOCAL ROLE service_role;\nSELECT set_config('request.jwt.claim.role','service_role',true);\nSELECT CASE WHEN public.authorize_tenant_ai_request('${organisation}','${issue.data!.id}','${created.data.user!.id}') THEN 'AUTHORISED' ELSE 'DENIED' END;\n`);
      let holding = false;
      for (let attempt = 0; attempt < 50 && !holding; attempt++) {
        const count = execFileSync('docker', ['exec', container, 'psql', '-XqAt', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', `SELECT count(*) FROM pg_stat_activity WHERE application_name='${readerName}' AND state='idle in transaction' AND query LIKE '%authorize_tenant_ai_request%'`], { encoding: 'utf8' }).trim();
        holding = count === '1';
        if (!holding) await delay(100);
      }
      expect(holding).toBe(true);
      writer.stdin.end(`BEGIN;\nUPDATE public.organisation_settings SET ai_enabled=false WHERE organisation_id='${organisation}';\nCOMMIT;\n\\q\n`);
      let waiting = false;
      for (let attempt = 0; attempt < 50 && !waiting; attempt++) {
        const count = execFileSync('docker', ['exec', container, 'psql', '-XqAt', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', `SELECT count(*) FROM pg_stat_activity WHERE application_name='${appName}' AND wait_event_type='Lock'`], { encoding: 'utf8' }).trim();
        waiting = count === '1';
        if (!waiting) await delay(100);
      }
      expect(waiting).toBe(true);
      reader.stdin.end('COMMIT;\n\\q\n');
      expect(await readerExit).toBe(0);
      expect(readerOutput).toContain('AUTHORISED');
      expect(await writerExit).toBe(0);
      expect((await service.rpc('authorize_tenant_ai_request', scope)).data).toBe(false);
      expect((await service.rpc('write_tenant_ai_result', { ...scope, p_status: 'UNAVAILABLE', p_suggestion: null })).data).toBe(false);
    } finally {
      reader.kill(); writer.kill();
    }
  }, 30000);
});
