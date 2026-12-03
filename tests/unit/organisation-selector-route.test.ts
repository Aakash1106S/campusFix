import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ context: vi.fn(), resolve: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getAuthenticatedContext: mocks.context }));
vi.mock('@/lib/auth/organisation-context', () => ({ resolveOrganisationContext: mocks.resolve }));
import { GET, POST } from '@/app/api/organisations/route';

function request(slug: string, origin = 'http://localhost') {
  return new NextRequest('http://localhost/api/organisations', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ slug }),
  });
}

describe('organisation selector endpoint', () => {
  beforeEach(() => vi.resetAllMocks());

  it('requires authentication for listing', async () => {
    mocks.context.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('returns only the membership RPC result with no-store caching', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ slug: 'campus-a', membership_status: 'ACTIVE' }], error: null });
    mocks.context.mockResolvedValue({ supabase: { rpc } });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('current_user_organisations');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ organisations: [{ slug: 'campus-a', membership_status: 'ACTIVE' }] });
  });

  it('rejects cross-origin selection before resolving membership', async () => {
    expect((await POST(request('campus-a', 'https://elsewhere.example'))).status).toBe(403);
    expect(mocks.resolve).not.toHaveBeenCalled();
  });

  it('does not set a selector for an unavailable membership', async () => {
    mocks.context.mockResolvedValue({ supabase: {} });
    mocks.resolve.mockResolvedValue({ status: 'membership_suspended' });
    const response = await POST(request('campus-a'));
    expect(response.status).toBe(403);
    expect(response.cookies.get('campusfix-organisation')).toBeUndefined();
  });

  it('stores only a verified active slug in an HTTP-only cookie', async () => {
    const supabase = {};
    mocks.context.mockResolvedValue({ supabase });
    mocks.resolve.mockResolvedValue({ status: 'active', slug: 'campus-a', organisationId: 'org-a', role: 'STUDENT' });
    const response = await POST(request('campus-a'));
    expect(response.status).toBe(200);
    expect(mocks.resolve).toHaveBeenCalledWith(supabase, 'campus-a');
    expect(response.cookies.get('campusfix-organisation')).toMatchObject({ value: 'campus-a', httpOnly: true, sameSite: 'lax' });
  });
});
