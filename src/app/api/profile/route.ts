import { NextResponse, type NextRequest } from 'next/server';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { profileUpdateSchema } from '@/lib/validations/auth';
import { z } from 'zod';

export async function GET() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { data, error } = await ctx.supabase.rpc('get_own_organisation_profile', { p_organisation_id: ctx.organisation.organisationId });
  if (error || !data?.[0]) return NextResponse.json({ error: 'Profile unavailable.' }, { status: 503 });
  return NextResponse.json({ profile: data[0] });
}

export async function PATCH(request: NextRequest) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = profileUpdateSchema.extend({
    organisationSlug: z.string().min(1).max(80), phone_number: z.string().trim().max(20).nullable(),
    student_id_number: z.string().trim().max(80).nullable(), department: z.string().trim().max(120).nullable(),
  }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  if (parsed.data.organisationSlug !== ctx.organisation.slug) return NextResponse.json({ error: 'Your selected organisation changed. Reload this page.' }, { status: 409 });

  const { full_name, phone_number, student_id_number, department } = parsed.data;

  const { error } = await ctx.supabase.rpc('update_own_organisation_profile', {
    p_organisation_id: ctx.organisation.organisationId,
    p_full_name: full_name, p_phone_number: phone_number || null,
    p_student_id_number: student_id_number || null, p_department: department || null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { data: updated, error: readError } = await ctx.supabase.rpc('get_own_organisation_profile', { p_organisation_id: ctx.organisation.organisationId });
  if (readError || !updated?.[0]) return NextResponse.json({ error: 'Profile saved but could not be loaded.' }, { status: 503 });
  return NextResponse.json({ profile: updated[0] });
}
