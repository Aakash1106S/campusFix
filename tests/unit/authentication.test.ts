import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: mocks.createClient,
}));

import { POST } from '@/app/api/auth/login/route';

function createSupabaseMock(role: 'STUDENT' | 'ADMIN', administratorMembership = false) {
  const signOut = vi.fn().mockResolvedValue({ error: null });
  const supabase = {
    rpc: vi.fn().mockResolvedValue({ data: administratorMembership ? [{ organisation_status: 'ACTIVE', membership_status: 'ACTIVE', membership_role: 'ORG_ADMIN', slug: 'test-org' }] : [], error: null }),
    auth: {
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { user: { id: 'auth-user-id' } },
        error: null,
      }),
      signOut,
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: { role, is_active: true },
            error: null,
          }),
        })),
      })),
    })),
  };
  return { supabase, signOut };
}

function loginRequest(body: object) {
  return new NextRequest('http://localhost/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('server-side portal login authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects administrator login without an eligible administrator membership', async () => {
    const { supabase, signOut } = createSupabaseMock('STUDENT');
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(
      loginRequest({ email: 'student@example.com', password: 'valid-password', portal: 'ADMIN' })
    );

    expect(response.status).toBe(403);
    expect((await response.json()).error).toMatch(/does not have administrator access/i);
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('does not let a submitted role override the database role', async () => {
    const { supabase } = createSupabaseMock('STUDENT');
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(
      loginRequest({
        email: 'student@example.com',
        password: 'valid-password',
        portal: 'STUDENT',
        role: 'ADMIN',
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ role: 'STUDENT' });
  });

  it('accepts administrator login based on membership even with a student profile', async () => {
    const { supabase } = createSupabaseMock('STUDENT', true);
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(
      loginRequest({ email: 'admin@example.com', password: 'valid-password', portal: 'ADMIN' })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ role: 'ADMIN' });
  });
});
