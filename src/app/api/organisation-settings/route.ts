import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import type { Json } from '@/types/database.types';

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(200),
  ticketPrefix: z.string().trim().regex(/^[A-Z0-9]{2,12}$/),
  aiEnabled: z.boolean(),
  organisationSlug: z.string().min(1).max(80),
  studentRegistrationPolicy: z.enum(['DISABLED', 'INVITATION_ONLY', 'APPROVAL_REQUIRED']),
  contactEmail: z.string().trim().email().max(254).nullable().optional(),
  contactPhone: z.string().trim().max(40).regex(/^[0-9+(). -]*$/).nullable().optional(),
  notifyStatusUpdates: z.boolean().optional(),
  notifyAssignmentUpdates: z.boolean().optional(),
});

export async function GET() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.organisation.role !== 'ORG_ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { data, error } = await ctx.supabase.rpc('get_organisation_admin_settings_v3', { p_organisation_id: ctx.organisation.organisationId });
  if (error || !data?.[0]) return NextResponse.json({ error: 'Organisation settings unavailable.' }, { status: 503 });
  return NextResponse.json({ settings: data[0] }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.organisation.role !== 'ORG_ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid settings.', details: parsed.error.flatten() }, { status: 400 });
  if (parsed.data.organisationSlug !== ctx.organisation.slug) return NextResponse.json({ error: 'Your selected organisation changed. Reload this page.' }, { status: 409 });
  const extra: Record<string, Json> = {};
  if (parsed.data.contactEmail !== undefined) extra.contact_email = parsed.data.contactEmail;
  if (parsed.data.contactPhone !== undefined) extra.contact_phone = parsed.data.contactPhone;
  if (parsed.data.notifyStatusUpdates !== undefined) extra.notify_status_updates = parsed.data.notifyStatusUpdates;
  if (parsed.data.notifyAssignmentUpdates !== undefined) extra.notify_assignment_updates = parsed.data.notifyAssignmentUpdates;
  const { error } = await ctx.supabase.rpc('update_organisation_admin_settings_v3', {
    p_organisation_id: ctx.organisation.organisationId,
    p_name: parsed.data.name,
    p_ticket_prefix: parsed.data.ticketPrefix,
    p_ai_enabled: parsed.data.aiEnabled,
    p_student_registration_policy: parsed.data.studentRegistrationPolicy,
    p_extra: extra,
  });
  if (error) return NextResponse.json({ error: 'Unable to update organisation settings.' }, { status: 400 });
  return NextResponse.json({ ok: true });
}
