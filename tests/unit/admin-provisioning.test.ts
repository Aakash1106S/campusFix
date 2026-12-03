import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ createAdminClient: vi.fn(), getAuthenticatedContext: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock('@/lib/supabase/server', () => ({ getAuthenticatedContext: mocks.getAuthenticatedContext }));

import { GET as listLegacy, POST as createLegacy } from '@/app/api/admin/provision/route';
import { DELETE as revokeLegacy } from '@/app/api/admin/provision/[id]/route';
import { GET as inspectLegacy, POST as acceptLegacy } from '@/app/api/auth/invitation/route';

describe('retired global administrator invitation endpoints', () => {
  it.each([
    ['list', listLegacy], ['create', createLegacy], ['revoke', revokeLegacy],
    ['inspect', inspectLegacy], ['accept', acceptLegacy],
  ] as const)('returns 410 for %s without opening a privileged client', async (_name, handler) => {
    const response = await handler();
    expect(response.status).toBe(410);
    expect((await response.json()).error).toContain('retired');
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
    expect(mocks.getAuthenticatedContext).not.toHaveBeenCalled();
  });
});
