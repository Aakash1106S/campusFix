import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: mocks.createClient,
}));

import { POST } from '@/app/api/auth/login/route';

function createSupabaseMock(
  role: 'STUDENT' | 'ADMIN',
  administratorMembership = false,
  options: {
    verified?: boolean;
    studentMembership?: boolean;
    suspended?: boolean;
    owner?: boolean;
    active?: boolean;
  } = {}
) {
  const signOut = vi.fn().mockResolvedValue({ error: null });

  const memberships: {
    organisation_status: string;
    membership_status: string;
    membership_role: 'STUDENT' | 'ORG_ADMIN';
    slug: string;
  }[] = [];

  if (administratorMembership) {
    memberships.push({
      organisation_status: 'ACTIVE',
      membership_status: options.suspended ? 'SUSPENDED' : 'ACTIVE',
      membership_role: 'ORG_ADMIN',
      slug: 'admin-org',
    });
  }

  if (options.studentMembership) {
    memberships.push({
      organisation_status: 'ACTIVE',
      membership_status: options.suspended ? 'SUSPENDED' : 'ACTIVE',
      membership_role: 'STUDENT',
      slug: 'student-org',
    });
  }

  const supabase = {
    rpc: vi.fn(async (name: string) => {
      if (name === 'current_user_organisations') {
        return { data: memberships, error: null };
      }

      if (name === 'is_platform_owner') {
        return { data: options.owner ?? false, error: null };
      }

      throw new Error(`Unexpected RPC: ${name}`);
    }),
    auth: {
      signInWithPassword: vi.fn().mockResolvedValue({
        data: {
          user: {
            id: 'auth-user-id',
            email_confirmed_at:
              options.verified === false
                ? null
                : '2026-01-01T00:00:00Z',
          },
        },
        error: null,
      }),
      signOut,
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              role,
              is_active: options.active ?? true,
            },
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

  it('rejects administrator-only accounts from student login', async () => {
    const { supabase, signOut } = createSupabaseMock('STUDENT', true);
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(loginRequest({
      email: 'admin@example.com',
      password: 'valid-password',
      portal: 'STUDENT',
    }));

    expect(response.status).toBe(403);
    expect((await response.json()).error).toMatch(/student portal access/i);
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('rejects unverified accounts', async () => {
    const { supabase, signOut } = createSupabaseMock(
      'STUDENT', false, { verified: false }
    );
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(loginRequest({
      email: 'student@example.com',
      password: 'valid-password',
      portal: 'STUDENT',
    }));

    expect(response.status).toBe(403);
    expect((await response.json()).error).toMatch(/verify your email/i);
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('rejects suspended administrator memberships', async () => {
    const { supabase } = createSupabaseMock(
      'STUDENT', true, { suspended: true }
    );
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(loginRequest({
      email: 'admin@example.com',
      password: 'valid-password',
      portal: 'ADMIN',
    }));

    expect(response.status).toBe(403);
  });

  it('accepts active student memberships', async () => {
    const { supabase } = createSupabaseMock(
      'STUDENT', false, { studentMembership: true }
    );
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(loginRequest({
      email: 'student@example.com',
      password: 'valid-password',
      portal: 'STUDENT',
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ role: 'STUDENT' });
    expect(response.cookies.get('campusfix-organisation')?.value)
      .toBe('student-org');
  });

  it('preserves new student onboarding without memberships', async () => {
    const { supabase } = createSupabaseMock('STUDENT');
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(loginRequest({
      email: 'new@example.com',
      password: 'valid-password',
      portal: 'STUDENT',
    }));

    expect(response.status).toBe(200);
  });

  it('rejects platform-owner-only accounts from student login', async () => {
    const { supabase } = createSupabaseMock(
      'STUDENT', false, { owner: true }
    );
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(loginRequest({
      email: 'owner@example.com',
      password: 'valid-password',
      portal: 'STUDENT',
    }));

    expect(response.status).toBe(403);
  });

  it('allows legitimate student and administrator memberships in separate organisations', async () => {
    const { supabase } = createSupabaseMock(
      'STUDENT', true, { studentMembership: true }
    );
    mocks.createClient.mockResolvedValue(supabase);

    const studentResponse = await POST(loginRequest({
      email: 'member@example.com',
      password: 'valid-password',
      portal: 'STUDENT',
    }));

    expect(studentResponse.status).toBe(200);
    expect(studentResponse.cookies.get('campusfix-organisation')?.value)
      .toBe('student-org');

    const adminResponse = await POST(loginRequest({
      email: 'member@example.com',
      password: 'valid-password',
      portal: 'ADMIN',
    }));

    expect(adminResponse.status).toBe(200);
    expect(adminResponse.cookies.get('campusfix-organisation')?.value)
      .toBe('admin-org');
  });

  it('rejects deactivated accounts', async () => {
    const { supabase } = createSupabaseMock(
      'STUDENT', true, { active: false }
    );
    mocks.createClient.mockResolvedValue(supabase);

    const response = await POST(loginRequest({
      email: 'admin@example.com',
      password: 'valid-password',
      portal: 'ADMIN',
    }));

    expect(response.status).toBe(403);
  });
});
