import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }));
import { POST } from '@/app/api/auth/logout/route';

describe('organisation selector logout', () => {
  it('clears the selector when the session is ended', async () => {
    mocks.createClient.mockResolvedValue({ auth: { signOut: vi.fn().mockResolvedValue({ error: null }) } });
    const response = await POST();
    expect(response.status).toBe(200);
    expect(response.cookies.get('campusfix-organisation')).toMatchObject({ value: '', maxAge: 0, path: '/' });
  });
});
