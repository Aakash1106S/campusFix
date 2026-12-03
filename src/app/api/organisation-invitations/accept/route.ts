import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedContext } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await getAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Sign in with the invited verified account.' }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const parsed = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invitation unavailable.' }, { status: 400 });
  const { data, error } = await ctx.supabase.rpc('accept_organisation_admin_invitation', { p_token: parsed.data.token });
  if (error || data !== 'ACCEPTED') return NextResponse.json({ error: 'Invitation unavailable or no longer valid.' }, { status: 403 });
  return NextResponse.json({ status: 'ACCEPTED' });
}
