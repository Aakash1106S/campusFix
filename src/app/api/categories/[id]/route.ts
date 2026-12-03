import { NextResponse, type NextRequest } from 'next/server';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { categoryUpdateSchema } from '@/lib/validations/catalog';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (ctx.organisation.role !== 'ORG_ADMIN') {
    return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = categoryUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from('categories')
    .update({
      ...parsed.data,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('organisation_id', ctx.organisation.organisationId)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ category: data });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (ctx.organisation.role !== 'ORG_ADMIN') {
    return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
  }

  const { id } = await params;

  const { error } = await ctx.supabase.from('categories').delete().eq('id', id).eq('organisation_id', ctx.organisation.organisationId);
  if (error) {
    return NextResponse.json(
      { error: 'Cannot delete a category already used by existing complaints. Deactivate it instead.' },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
