import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import type { OrganisationRole } from '@/types/tenant.types';

export type OrganisationResolution =
  | { status: 'active'; organisationId: string; slug: string; name: string; role: OrganisationRole }
  | { status: 'unavailable' | 'membership_pending' | 'membership_suspended' | 'not_found' | 'error' };

/** A slug is an untrusted selector. RPCs use the verified caller's session. */
export async function resolveOrganisationContext(
  supabase: SupabaseClient<Database>,
  slug: string
): Promise<OrganisationResolution> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return { status: 'not_found' };
  }
  const { data, error } = await supabase.rpc('current_user_organisations');
  if (error || !data) return { status: 'error' };
  const match = data.find((item) => item.slug === slug);
  if (!match) return { status: 'not_found' };
  if (match.organisation_status !== 'ACTIVE') return { status: 'unavailable' };
  if (match.membership_status === 'PENDING') return { status: 'membership_pending' };
  if (match.membership_status === 'SUSPENDED') return { status: 'membership_suspended' };
  if (match.membership_status !== 'ACTIVE' || !['STUDENT', 'ORG_ADMIN'].includes(match.membership_role)) {
    return { status: 'error' };
  }
  const eligibility = await supabase.rpc('has_active_organisation_membership', {
    p_organisation_id: match.organisation_id,
  });
  if (eligibility.error) return { status: 'error' };
  if (!eligibility.data) return { status: 'unavailable' };
  if (match.membership_role === 'ORG_ADMIN') {
    const admin = await supabase.rpc('is_organisation_admin', { p_organisation_id: match.organisation_id });
    if (admin.error) return { status: 'error' };
    if (!admin.data) return { status: 'unavailable' };
  }
  return {
    status: 'active', organisationId: match.organisation_id, slug: match.slug,
    name: match.organisation_name, role: match.membership_role as OrganisationRole,
  };
}
