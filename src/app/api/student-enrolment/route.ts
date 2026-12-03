import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';

const createSchema = z.object({ organisationSlug: z.string().min(1).max(80), email: z.string().trim().email().max(254).nullable(), maxUses: z.number().int().min(1).max(100) }).refine(v => !v.email || v.maxUses === 1);
const revokeSchema = z.object({ organisationSlug: z.string().min(1).max(80), id: z.string().uuid() });
async function admin() {
  const ctx = await getTenantAuthenticatedContext();
  return ctx?.organisation.role === 'ORG_ADMIN' ? ctx : null;
}
export async function GET(request: NextRequest) {
  const ctx = await admin();
  if (!ctx) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (request.nextUrl.searchParams.get('organisation') !== ctx.organisation.slug) return NextResponse.json({ error: 'Organisation selection changed.' }, { status: 409 });
  const { data, error } = await ctx.supabase.rpc('list_student_enrolment_tokens', { p_organisation_id: ctx.organisation.organisationId });
  if (error) return NextResponse.json({ error: 'Unable to load enrolment codes.' }, { status: 503 });
  return NextResponse.json({ tokens: data }, { headers: { 'Cache-Control': 'no-store' } });
}
export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await admin();
  if (!ctx) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let body: unknown; try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid enrolment code.' }, { status: 400 });
  if (parsed.data.organisationSlug !== ctx.organisation.slug) return NextResponse.json({ error: 'Organisation selection changed.' }, { status: 409 });
  const { data, error } = await ctx.supabase.rpc('create_student_enrolment_token', { p_organisation_id: ctx.organisation.organisationId, p_email: parsed.data.email, p_max_uses: parsed.data.maxUses });
  if (error || !data?.[0]) return NextResponse.json({ error: 'Unable to create enrolment code.' }, { status: 400 });
  return NextResponse.json(data[0], { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
export async function DELETE(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await admin();
  if (!ctx) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let body: unknown; try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  const parsed = revokeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  if (parsed.data.organisationSlug !== ctx.organisation.slug) return NextResponse.json({ error: 'Organisation selection changed.' }, { status: 409 });
  const { data, error } = await ctx.supabase.rpc('revoke_student_enrolment_token', { p_organisation_id: ctx.organisation.organisationId, p_id: parsed.data.id });
  if (error || !data) return NextResponse.json({ error: 'Code unavailable.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
