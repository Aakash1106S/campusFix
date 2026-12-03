import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  getAuthenticatedContext: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: mocks.createAdminClient,
}));

vi.mock('@/lib/supabase/server', () => ({
  getTenantAuthenticatedContext: mocks.getAuthenticatedContext,
}));

import { PATCH } from '@/app/api/admin/users/[id]/route';

describe('administrator user updates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects direct ADMIN role assignment in favor of invitations', async () => {
    const profileUpdate = vi.fn();
    mocks.getAuthenticatedContext.mockResolvedValue({
      userId: 'active-admin-id',
      profile: { role: 'ADMIN' },
      organisation: { role: 'ORG_ADMIN', slug: 'test-org' },
      supabase: {
        from: vi.fn(() => ({ update: profileUpdate })),
      },
    });

    const response = await PATCH(
      new NextRequest('http://localhost/api/admin/users/student-id', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'ADMIN', organisationSlug: 'test-org' }),
      }),
      { params: Promise.resolve({ id: 'student-id' }) }
    );

    expect(response.status).toBe(403);
    expect((await response.json()).error).toMatch(/only be granted through an invitation/i);
    expect(profileUpdate).not.toHaveBeenCalled();
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
  });

  it('rejects direct role assignment from a student', async () => {
    mocks.getAuthenticatedContext.mockResolvedValue({
      userId: 'student-id',
      profile: { role: 'STUDENT' },
      organisation: { role: 'STUDENT' },
    });

    const response = await PATCH(
      new NextRequest('http://localhost/api/admin/users/other-id', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'ADMIN' }),
      }),
      { params: Promise.resolve({ id: 'other-id' }) }
    );

    expect(response.status).toBe(403);
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
  });
});
