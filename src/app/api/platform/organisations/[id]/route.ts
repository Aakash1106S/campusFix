import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getPlatformOwnerContext } from '@/lib/auth/platform-owner';

const schema = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']), reason: z.string().trim().min(5).max(1000) });
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await getPlatformOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = z.string().uuid().safeParse((await params).id);
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!id.success || !parsed.success) return NextResponse.json({ error: 'A valid status and reason are required.' }, { status: 400 });
  const { error } = await ctx.supabase.rpc('owner_set_organisation_status', { p_organisation_id: id.data, p_status: parsed.data.status, p_reason: parsed.data.reason });
  if (error) return NextResponse.json({ error: 'Organisation status could not be changed.' }, { status: 409 });
  return NextResponse.json({ ok: true });
}
