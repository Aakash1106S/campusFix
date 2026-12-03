import { createHash, randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { sendOrganisationInvitation } from '@/lib/email/organisation-invitation';

const schema = z.object({ email: z.string().trim().email().max(254).transform(value => value.toLowerCase()), organisationSlug: z.string().min(1).max(80) });
export async function GET(request: NextRequest) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.organisation.role !== 'ORG_ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (request.nextUrl.searchParams.get('organisation') !== ctx.organisation.slug) return NextResponse.json({ error: 'Organisation selection changed.' }, { status: 409 });
  const { data, error } = await ctx.supabase.rpc('list_tenant_admin_invitations', { p_organisation_id: ctx.organisation.organisationId });
  if (error) return NextResponse.json({ error: 'Unable to load invitations.' }, { status: 503 });
  return NextResponse.json({ invitations: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
}
export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.organisation.role !== 'ORG_ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid invitation.' }, { status: 400 });
  if (parsed.data.organisationSlug !== ctx.organisation.slug) return NextResponse.json({ error: 'Your selected organisation changed. Reload this page.' }, { status: 409 });
  const token = randomBytes(32).toString('hex');
  const { data, error } = await ctx.supabase.rpc('create_tenant_admin_invitation', {
    p_organisation_id: ctx.organisation.organisationId, p_email: parsed.data.email,
    p_token_hash: createHash('sha256').update(token).digest('hex'),
  });
  if (error || !data) return NextResponse.json({ error: 'Unable to create invitation. Check for an existing pending invitation or try again later.' }, { status: 409 });
  const sent = await sendOrganisationInvitation(parsed.data.email, token);
  return NextResponse.json({ invitationId: data, delivery: sent ? 'sent' : 'pending' }, { status: sent ? 201 : 202 });
}
