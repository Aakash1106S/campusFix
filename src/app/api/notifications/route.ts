import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';

const markReadSchema = z.object({
  id: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
  organisationSlug: z.string().min(1).max(80),
});

export async function GET(request: NextRequest) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (request.nextUrl.searchParams.get('organisation') !== ctx.organisation.slug) return NextResponse.json({ error: 'Organisation selection changed.' }, { status: 409 });

  const { data, error } = await ctx.supabase
    .from('notifications')
    .select('*')
    .eq('user_id', ctx.userId)
    .eq('organisation_id', ctx.organisation.organisationId)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const notifications = data ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return NextResponse.json({ notifications, unreadCount });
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

  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  if (parsed.data.organisationSlug !== ctx.organisation.slug) return NextResponse.json({ error: 'Organisation selection changed.' }, { status: 409 });

  const now = new Date().toISOString();

  if (parsed.data.markAll) {
    const { error } = await ctx.supabase
      .from('notifications')
      .update({ is_read: true, read_at: now })
      .eq('user_id', ctx.userId)
      .eq('organisation_id', ctx.organisation.organisationId)
      .eq('is_read', false);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  if (parsed.data.id) {
    const { error } = await ctx.supabase
      .from('notifications')
      .update({ is_read: true, read_at: now })
      .eq('id', parsed.data.id)
      .eq('user_id', ctx.userId)
      .eq('organisation_id', ctx.organisation.organisationId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Provide id or markAll=true' }, { status: 400 });
}
