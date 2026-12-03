import { createHash, randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedContext, getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { sendOrganisationInvitation } from '@/lib/email/organisation-invitation';

const schema = z.object({ organisationId: z.string().uuid() });
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await getAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = z.string().uuid().safeParse((await params).id);
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!id.success || !parsed.success) return NextResponse.json({ error: 'Invalid invitation.' }, { status: 400 });
  const tenant = await getTenantAuthenticatedContext();
  if (!tenant || tenant.organisation.organisationId !== parsed.data.organisationId || tenant.organisation.role !== 'ORG_ADMIN') {
    const owner = await ctx.supabase.rpc('is_platform_owner');
    if (owner.error || owner.data !== true) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const token = randomBytes(32).toString('hex');
  const { data: email, error } = await ctx.supabase.rpc('rotate_tenant_admin_invitation', { p_organisation_id: parsed.data.organisationId, p_invitation_id: id.data, p_token_hash: createHash('sha256').update(token).digest('hex') });
  if (error || !email) return NextResponse.json({ error: 'Invitation unavailable.' }, { status: 404 });
  const sent = await sendOrganisationInvitation(email, token);
  return NextResponse.json({ delivery: sent ? 'sent' : 'pending' }, { status: sent ? 200 : 202 });
}
