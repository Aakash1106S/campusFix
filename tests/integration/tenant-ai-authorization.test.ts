import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (!['http://127.0.0.1:57321', 'http://127.0.0.1:60321'].includes(url) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires an explicitly isolated local test project.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, options);

describe('transactional AI tenant authorisation', () => {
  it('rechecks consent, identity and tenant ownership at every privileged operation', async () => {
    const suffix = randomUUID(), orgA = randomUUID(), orgB = randomUUID(), password = `Local-${randomUUID()}!`;
    async function user(label: string) {
      const email = `${label}-${suffix}@example.test`;
      const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
      expect(created.error).toBeNull();
      const session = createClient(url, process.env.ANON_KEY!, options);
      expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
      return { id: created.data.user!.id, session };
    }
    const alice = await user('ai-alice'), bob = await user('ai-bob');
    expect((await service.from('organisations').insert([
      { id: orgA, name: 'AI A', slug: `ai-a-${suffix}`, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString() },
      { id: orgB, name: 'AI B', slug: `ai-b-${suffix}`, organisation_type: 'education', status: 'ACTIVE', approved_at: new Date().toISOString() },
    ])).error).toBeNull();
    expect((await service.from('organisation_settings').insert([{ organisation_id: orgA, ai_enabled: true }, { organisation_id: orgB, ai_enabled: true }])).error).toBeNull();
    expect((await service.from('organisation_memberships').insert([
      { organisation_id: orgA, user_id: alice.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
      { organisation_id: orgB, user_id: bob.id, role: 'STUDENT', status: 'ACTIVE', joined_at: new Date().toISOString() },
    ])).error).toBeNull();
    expect((await service.from('categories').insert([{ organisation_id: orgA, code: 'AICAT', name: 'AI category A' }, { organisation_id: orgB, code: 'AICAT', name: 'AI category B' }])).error).toBeNull();
    const body = { title: 'AI authorization fixture', description: 'A local and isolated AI fixture.', category: 'AICAT', building: 'Same block', floor: '1', room_or_area: '101' };
    const first = await alice.session.from('issues').insert({ ...body, organisation_id: orgA, reporter_id: alice.id }).select().single();
    const candidate = await alice.session.from('issues').insert({ ...body, organisation_id: orgA, reporter_id: alice.id }).select().single();
    const foreign = await bob.session.from('issues').insert({ ...body, organisation_id: orgB, reporter_id: bob.id }).select().single();
    expect(first.error).toBeNull(); expect(candidate.error).toBeNull(); expect(foreign.error).toBeNull();
    expect(first.data!.ai_status).toBe('UNAVAILABLE');
    for (const ai_status of ['PENDING', 'COMPLETED', 'OVERRIDDEN']) {
      expect((await alice.session.from('issues').insert({ ...body, organisation_id: orgA, reporter_id: alice.id, ai_status })).error).not.toBeNull();
    }
    expect((await alice.session.from('issues').insert({ ...body, organisation_id: orgA, reporter_id: alice.id, ai_summary: 'Forged suggestion' })).error).not.toBeNull();
    expect((await alice.session.from('issues').update({ ai_status: 'PENDING' }).eq('id', first.data!.id)).error).not.toBeNull();
    const scope = { p_organisation_id: orgA, p_issue_id: first.data!.id, p_actor_id: alice.id };
    expect((await alice.session.rpc('authorize_tenant_ai_request', scope)).error).not.toBeNull();
    expect((await bob.session.rpc('read_tenant_ai_candidates', scope)).error).not.toBeNull();
    expect((await service.rpc('authorize_tenant_ai_request', { ...scope, p_actor_id: bob.id })).data).toBe(false);
    expect((await service.rpc('authorize_tenant_ai_request', scope)).data).toBe(true);
    expect((await service.rpc('read_tenant_ai_candidates', scope)).data).toEqual([]);
    const suggestion = { suggested_category: 'AICAT', suggested_priority: 'LOW', executive_summary: 'Inspect the light.', suggested_department: 'Facilities' };
    const result = { ...scope, p_status: 'COMPLETED', p_suggestion: suggestion };
    const duplicate = { ...scope, p_primary_issue_id: candidate.data!.id, p_title: 'Possible duplicate', p_confidence: 90 };
    expect((await service.rpc('write_tenant_ai_duplicate', { ...duplicate, p_primary_issue_id: foreign.data!.id })).data).toBe(false);
    expect((await service.from('organisation_settings').update({ ai_enabled: false }).eq('organisation_id', orgA)).error).toBeNull();
    expect((await service.rpc('write_tenant_ai_result', result)).data).toBe(false);
    expect((await service.rpc('read_tenant_ai_candidates', scope)).data).toEqual([]);
    expect((await service.rpc('write_tenant_ai_duplicate', duplicate)).data).toBe(false);
    expect((await service.from('organisation_settings').update({ ai_enabled: true }).eq('organisation_id', orgA)).error).toBeNull();
    expect((await service.from('organisation_memberships').update({ status: 'SUSPENDED' }).eq('organisation_id', orgA).eq('user_id', alice.id)).error).toBeNull();
    expect((await service.rpc('write_tenant_ai_result', result)).data).toBe(false);
    expect((await service.from('organisation_memberships').update({ status: 'ACTIVE' }).eq('organisation_id', orgA).eq('user_id', alice.id)).error).toBeNull();
    expect((await service.from('organisations').update({ status: 'SUSPENDED' }).eq('id', orgA)).error).toBeNull();
    expect((await service.rpc('authorize_tenant_ai_request', scope)).data).toBe(false);
    expect((await service.rpc('write_tenant_ai_result', result)).data).toBe(false);
    expect((await service.from('organisations').update({ status: 'ACTIVE' }).eq('id', orgA)).error).toBeNull();
    expect((await service.rpc('write_tenant_ai_result', result)).data).toBe(true);
    const candidates = await service.rpc('read_tenant_ai_candidates', scope);
    expect(candidates.error).toBeNull();
    expect(candidates.data.map((row: { id: string }) => row.id)).toContain(candidate.data!.id);
    expect(candidates.data.map((row: { id: string }) => row.id)).not.toContain(foreign.data!.id);
    expect((await service.rpc('write_tenant_ai_duplicate', { ...duplicate, p_primary_issue_id: foreign.data!.id })).data).toBe(false);
    const duplicateResults = await Promise.all([
      service.rpc('write_tenant_ai_duplicate', duplicate),
      service.rpc('write_tenant_ai_duplicate', duplicate),
    ]);
    expect(duplicateResults.every(item => item.error === null)).toBe(true);
    expect(duplicateResults.filter(item => item.data === true)).toHaveLength(1);
    expect((await service.rpc('write_tenant_ai_result', { ...result, p_status: 'UNAVAILABLE', p_suggestion: null })).data).toBe(false);
    const saved = await alice.session.from('issues').select('ai_status,ai_suggested_category').eq('id', first.data!.id).single();
    expect(saved.data).toEqual({ ai_status: 'COMPLETED', ai_suggested_category: 'AICAT' });
    expect((await service.from('issues').update({ ai_status: 'OVERRIDDEN' }).eq('id', first.data!.id)).error).toBeNull();
    expect((await service.rpc('authorize_tenant_ai_request', scope)).data).toBe(false);
    expect((await service.rpc('read_tenant_ai_candidates', scope)).data).toEqual([]);
    expect((await service.rpc('write_tenant_ai_duplicate', duplicate)).data).toBe(false);

    // Competing service retries for a different report serialize on the row;
    // one may commit a completed result and later attempts cannot overwrite it.
    const candidateScope = { ...scope, p_issue_id: candidate.data!.id };
    const competing = await Promise.all([
      service.rpc('write_tenant_ai_result', { ...result, ...candidateScope }),
      service.rpc('write_tenant_ai_result', { ...result, ...candidateScope }),
    ]);
    expect(competing.every(item => item.error === null)).toBe(true);
    expect(competing.filter(item => item.data === true)).toHaveLength(1);
  }, 30000);
});
