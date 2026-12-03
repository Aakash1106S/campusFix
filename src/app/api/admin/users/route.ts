import { NextResponse } from 'next/server';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';

export async function GET() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (ctx.organisation.role !== 'ORG_ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { data, error } = await ctx.supabase.rpc('list_organisation_members_v2', { p_organisation_id: ctx.organisation.organisationId });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ users: data ?? [] });
}
