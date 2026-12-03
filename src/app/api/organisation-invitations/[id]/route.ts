import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.organisation.role !== 'ORG_ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const id = z.string().uuid().safeParse((await params).id);
  if (!id.success) return NextResponse.json({ error: 'Invalid invitation.' }, { status: 400 });
  const { data, error } = await ctx.supabase.rpc('revoke_tenant_admin_invitation', { p_organisation_id: ctx.organisation.organisationId, p_invitation_id: id.data });
  if (error || !data) return NextResponse.json({ error: 'Invitation unavailable.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
