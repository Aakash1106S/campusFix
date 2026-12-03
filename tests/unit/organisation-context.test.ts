import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

vi.mock('server-only', () => ({}));
import { resolveOrganisationContext } from '@/lib/auth/organisation-context';

const entry = { organisation_id: 'org-a', slug: 'campus-a', organisation_name: 'Campus A', organisation_status: 'ACTIVE', membership_status: 'ACTIVE', membership_role: 'ORG_ADMIN' };
function client(rows: object[], eligible = true) {
  const rpc = vi.fn(async (name: string) => name === 'current_user_organisations'
    ? { data: rows, error: null } : { data: eligible, error: null });
  return { rpc, supabase: { rpc } as unknown as SupabaseClient<Database> };
}
describe('untrusted organisation selection', () => {
  it('returns only a matching eligible membership and rechecks database eligibility', async () => {
    const mock = client([entry]);
    expect(await resolveOrganisationContext(mock.supabase, 'campus-a')).toEqual({ status: 'active', organisationId: 'org-a', slug: 'campus-a', name: 'Campus A', role: 'ORG_ADMIN' });
    expect(mock.rpc).toHaveBeenCalledWith('has_active_organisation_membership', { p_organisation_id: 'org-a' });
    expect(mock.rpc).toHaveBeenCalledWith('is_organisation_admin', { p_organisation_id: 'org-a' });
    expect(await resolveOrganisationContext(mock.supabase, 'other')).toEqual({ status: 'not_found' });
  });
  it('fails closed for malformed selectors, inactive memberships and lost eligibility', async () => {
    expect(await resolveOrganisationContext(client([entry]).supabase, '../campus-a')).toEqual({ status: 'not_found' });
    expect(await resolveOrganisationContext(client([{ ...entry, membership_status: 'SUSPENDED' }]).supabase, 'campus-a')).toEqual({ status: 'membership_suspended' });
    expect(await resolveOrganisationContext(client([{ ...entry, organisation_status: 'SUSPENDED' }]).supabase, 'campus-a')).toEqual({ status: 'unavailable' });
    expect(await resolveOrganisationContext(client([entry], false).supabase, 'campus-a')).toEqual({ status: 'unavailable' });
  });
  it('fails closed if an administrator role is revoked after the selector read', async () => {
    const rpc = vi.fn(async (name: string) => name === 'current_user_organisations'
      ? { data: [entry], error: null }
      : { data: name === 'has_active_organisation_membership', error: null });
    const supabase = { rpc } as unknown as SupabaseClient<Database>;
    expect(await resolveOrganisationContext(supabase, 'campus-a')).toEqual({ status: 'unavailable' });
  });
});
