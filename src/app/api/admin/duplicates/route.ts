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

  const { data: groups, error } = await ctx.supabase
    .from('issue_groups')
    .select(
      `
      *,
      primary_issue:issues!issue_groups_primary_issue_id_fkey(id, ticket_number, title, description, category, priority, status, building, floor, room_or_area, created_at),
      members:issue_group_members(
        id,
        added_at,
        issue:issues(id, ticket_number, title, description, category, priority, status, building, floor, room_or_area, created_at)
      )
    `
    )
    .eq('organisation_id', ctx.organisation.organisationId)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ groups: groups ?? [] });
}
