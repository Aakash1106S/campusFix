import { NextResponse, type NextRequest } from 'next/server';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { locationCreateSchema } from '@/lib/validations/catalog';
import { z } from 'zod';

export async function GET(request: NextRequest) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const includeInactive =
    request.nextUrl.searchParams.get('all') === 'true' && ctx.organisation.role === 'ORG_ADMIN';

  let query = ctx.supabase
    .from('campus_locations')
    .select('*')
    .eq('organisation_id', ctx.organisation.organisationId)
    .order('zone', { ascending: true })
    .order('building', { ascending: true })
    .order('floor', { ascending: true })
    .order('room_or_area', { ascending: true });

  if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ locations: data ?? [] });
}

export async function POST(request: NextRequest) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (ctx.organisation.role !== 'ORG_ADMIN') {
    return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = locationCreateSchema.extend({ organisationSlug: z.string().min(1).max(80) }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  if (parsed.data.organisationSlug !== ctx.organisation.slug) return NextResponse.json({ error: 'Your selected organisation changed. Reload this page.' }, { status: 409 });
  const location = locationCreateSchema.parse(parsed.data);

  const { data, error } = await ctx.supabase
    .from('campus_locations')
    .insert({
      ...location,
      organisation_id: ctx.organisation.organisationId,
      created_by: ctx.userId,
    })
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ location: data }, { status: 201 });
}
