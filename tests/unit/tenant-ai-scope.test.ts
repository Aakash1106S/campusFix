import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  getAuthenticatedContext: vi.fn(), createAdminClient: vi.fn(),
  runAdvisoryTriage: vi.fn(), detectDuplicateCandidate: vi.fn(), isWithinRateLimit: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({ getTenantAuthenticatedContext: mocks.getAuthenticatedContext }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock('@/lib/gemini/triage', () => ({ runAdvisoryTriage: mocks.runAdvisoryTriage, detectDuplicateCandidate: mocks.detectDuplicateCandidate }));
vi.mock('@/lib/security/rate-limit', () => ({ isWithinRateLimit: mocks.isWithinRateLimit }));
import { POST } from '@/app/api/issues/route';

function setup(organisationId: string | null) {
  const issue = { id: 'issue-1', organisation_id: organisationId, ticket_number: 'CF-2026-0001', title: 'Broken light', description: 'A broken classroom light.', building: 'A', floor: '1', room_or_area: '101', category: 'ELECTRICAL', ai_status: 'UNAVAILABLE' };
  const categoryRows = [
    { organisation_id: 'organisation-a', is_active: true, code: 'ELECTRICAL', name: 'Selected catalog' },
    { organisation_id: 'organisation-b', is_active: true, code: 'PRIVATE_B', name: 'Other tenant secret category' },
  ];
  const candidateRows = [
    { ...issue, id: 'issue-a', organisation_id: 'organisation-a', title: 'Selected tenant issue' },
    { ...issue, id: 'issue-b', organisation_id: 'organisation-b', title: 'Other tenant secret issue' },
  ];
  const categoryFilter: Record<string, unknown> = {};
  const categories = { select: vi.fn().mockReturnThis(), eq: vi.fn((key: string, value: unknown) => {
    categoryFilter[key] = value;
    if (key === 'is_active') return Promise.resolve({ data: categoryRows.filter(row => row.organisation_id === categoryFilter.organisation_id && row.is_active === value) });
    return categories;
  }) };
  const issueRead = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: issue, error: null }) };
  const supabase = { rpc: vi.fn().mockResolvedValue({ data: true, error: null }), from: vi.fn((table: string) => table === 'categories' ? categories : { ...issueRead, insert: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: issue, error: null }) }) }) }) };
  const serviceRpc = vi.fn(async (name: string, args: { p_organisation_id: string }): Promise<{ data: unknown; error: unknown }> => {
    if (name === 'authorize_tenant_ai_request') return { data: true, error: null };
    if (name === 'write_tenant_ai_result') return { data: true, error: null };
    if (name === 'read_tenant_ai_candidates') return { data: candidateRows.filter(row => row.organisation_id === args.p_organisation_id), error: null };
    return { data: true, error: null };
  });
  mocks.getAuthenticatedContext.mockResolvedValue({ supabase, userId: 'user-1', profile: { role: 'STUDENT' }, organisation: { organisationId: 'organisation-a', slug: 'organisation-a', role: 'STUDENT' } });
  mocks.createAdminClient.mockReturnValue({ rpc: serviceRpc });
  mocks.runAdvisoryTriage.mockResolvedValue({ aiStatus: 'UNAVAILABLE', suggestion: null });
  mocks.detectDuplicateCandidate.mockResolvedValue(null);
  mocks.isWithinRateLimit.mockResolvedValue(true);
  return { serviceRpc, supabase, issue };
}
function request() {
  return new NextRequest('http://localhost/api/issues', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organisation_slug: 'organisation-a', title: 'Broken light', description: 'A broken classroom light.', category: 'ELECTRICAL', priority: 'MEDIUM', building: 'A block', floor: '1', room_or_area: '101' }) });
}

describe('transactionally scoped service-role AI operations', () => {
  beforeEach(() => vi.resetAllMocks());
  it('does not run AI or privileged processing when AI is disabled', async () => {
    const { supabase } = setup('organisation-a');
    supabase.rpc.mockResolvedValue({ data: false, error: null });
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect((await response.json()).issue.ai_status).toBe('UNAVAILABLE');
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
    expect(mocks.runAdvisoryTriage).not.toHaveBeenCalled();
  });
  it('returns the persisted unavailable status when the service client is missing', async () => {
    setup('organisation-a');
    mocks.createAdminClient.mockReturnValue(null);
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect((await response.json()).issue.ai_status).toBe('UNAVAILABLE');
    expect(mocks.runAdvisoryTriage).not.toHaveBeenCalled();
  });
  it('does not read or write when a legacy issue has no tenant', async () => {
    const { serviceRpc } = setup(null);
    expect((await POST(request())).status).toBe(201);
    expect(serviceRpc).not.toHaveBeenCalled();
    expect(mocks.runAdvisoryTriage).not.toHaveBeenCalled();
  });
  it('does not send an AI request if transactional eligibility fails', async () => {
    const { serviceRpc } = setup('organisation-a');
    serviceRpc.mockResolvedValueOnce({ data: false, error: null });
    expect((await POST(request())).status).toBe(201);
    expect(mocks.runAdvisoryTriage).not.toHaveBeenCalled();
    expect(serviceRpc).toHaveBeenCalledTimes(1);
  });
  it('does not read candidates when revocation blocks the result write', async () => {
    const { serviceRpc } = setup('organisation-a');
    serviceRpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: null, error: null });
    expect((await POST(request())).status).toBe(201);
    expect(serviceRpc.mock.calls.map(([name]) => name)).toEqual(['authorize_tenant_ai_request', 'write_tenant_ai_result']);
    expect(mocks.detectDuplicateCandidate).not.toHaveBeenCalled();
  });
  it('sends only selected-organisation categories and candidates to AI', async () => {
    const { serviceRpc } = setup('organisation-a');
    mocks.runAdvisoryTriage.mockResolvedValue({ aiStatus: 'COMPLETED', suggestion: { suggested_category: 'ELECTRICAL', suggested_priority: 'LOW', executive_summary: 'Inspect the light.', suggested_department: 'Facilities', reasoning: 'Low impact' } });
    expect((await POST(request())).status).toBe(201);
    const triage = mocks.runAdvisoryTriage.mock.calls[0][0];
    const duplicateCandidates = mocks.detectDuplicateCandidate.mock.calls[0][1];
    expect(triage.availableCategories).toEqual([expect.objectContaining({ code: 'ELECTRICAL' })]);
    expect(JSON.stringify([triage, duplicateCandidates])).not.toContain('Other tenant secret');
    expect(duplicateCandidates).toHaveLength(1);
    expect(duplicateCandidates[0].id).toBe('issue-a');
    for (const [, args] of serviceRpc.mock.calls) expect(args).toMatchObject({ p_organisation_id: 'organisation-a', p_issue_id: 'issue-1', p_actor_id: 'user-1' });
  });
  it('uses the same revocation-aware RPC to record AI fallback', async () => {
    const { serviceRpc } = setup('organisation-a');
    mocks.runAdvisoryTriage.mockRejectedValue(new Error('AI unavailable'));
    expect((await POST(request())).status).toBe(201);
    expect(serviceRpc).toHaveBeenCalledWith('write_tenant_ai_result', expect.objectContaining({ p_organisation_id: 'organisation-a', p_status: 'UNAVAILABLE' }));
  });
  it('does not scan or propose duplicates after an unavailable AI result', async () => {
    const { serviceRpc } = setup('organisation-a');
    expect((await POST(request())).status).toBe(201);
    expect(serviceRpc.mock.calls.map(([name]) => name)).toEqual(['authorize_tenant_ai_request', 'write_tenant_ai_result']);
    expect(mocks.detectDuplicateCandidate).not.toHaveBeenCalled();
  });
  it('returns the saved complaint even if the best-effort fallback transport fails', async () => {
    const { serviceRpc } = setup('organisation-a');
    mocks.runAdvisoryTriage.mockRejectedValue(new Error('AI unavailable'));
    serviceRpc.mockResolvedValueOnce({ data: true, error: null }).mockRejectedValueOnce(new Error('Transport unavailable'));
    expect((await POST(request())).status).toBe(201);
  });
  it('retries an invalid model result as unavailable through the guarded RPC', async () => {
    const { serviceRpc } = setup('organisation-a');
    serviceRpc.mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'Category was deactivated' } })
      .mockResolvedValueOnce({ data: false, error: null });
    expect((await POST(request())).status).toBe(201);
    expect(serviceRpc).toHaveBeenLastCalledWith('write_tenant_ai_result', expect.objectContaining({ p_status: 'UNAVAILABLE' }));
    expect(serviceRpc).toHaveBeenCalledTimes(3);
    expect(mocks.detectDuplicateCandidate).not.toHaveBeenCalled();
  });
});
