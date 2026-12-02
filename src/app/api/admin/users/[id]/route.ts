import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { adminUserUpdateSchema } from '@/lib/validations/catalog';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (ctx.profile.role !== 'ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = adminUserUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // Prevent an admin from accidentally locking themselves out or demoting themselves
  if (id === ctx.userId) {
    if (parsed.data.role && parsed.data.role !== 'ADMIN') {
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

  const { data, error } = await ctx.supabase
    .from('profiles')
    .update(parsed.data)
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ user: data });
}
