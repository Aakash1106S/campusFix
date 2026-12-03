import { NextResponse, type NextRequest } from 'next/server';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { adminUserUpdateSchema } from '@/lib/validations/catalog';
import { z } from 'zod';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (ctx.organisation.role !== 'ORG_ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = adminUserUpdateSchema.extend({ organisationSlug: z.string().min(1).max(80) }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  if (parsed.data.organisationSlug !== ctx.organisation.slug) return NextResponse.json({ error: 'Your selected organisation changed. Reload this page.' }, { status: 409 });

  if (parsed.data.role === 'ADMIN') {
    return NextResponse.json(
      { error: 'Administrator access can only be granted through an invitation.' },
      { status: 403 }
    );
  }

  // Prevent an admin from accidentally locking themselves out or demoting themselves
  if (id === ctx.userId) {
    if (parsed.data.role === 'STUDENT') {
      return NextResponse.json(
        { error: 'You cannot demote your own administrator account.' },
        { status: 400 }
      );
    }
    if (parsed.data.is_active === false) {
      return NextResponse.json(
        { error: 'You cannot deactivate your own account.' },
        { status: 400 }
      );
    }
  }

  if (parsed.data.department !== undefined || (parsed.data.role === undefined && parsed.data.is_active === undefined)) {
    return NextResponse.json({ error: 'No supported membership change provided.' }, { status: 400 });
  }
  const { error } = await ctx.supabase.rpc('update_organisation_membership', {
    p_organisation_id: ctx.organisation.organisationId,
    p_user_id: id,
    p_role: parsed.data.role ?? null,
    p_status: parsed.data.is_active === undefined ? null : parsed.data.is_active ? 'ACTIVE' : 'SUSPENDED',
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const { data: members, error: listError } = await ctx.supabase.rpc('list_organisation_members_v2', { p_organisation_id: ctx.organisation.organisationId });
  const member = members?.find(item => item.id === id);
  if (listError || !member) return NextResponse.json({ error: 'Membership updated but could not be loaded.' }, { status: 500 });
  return NextResponse.json({ user: member });
}
