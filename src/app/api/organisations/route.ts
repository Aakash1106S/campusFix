import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { resolveOrganisationContext } from '@/lib/auth/organisation-context';

const selectorSchema = z.object({
  slug: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});

/** Lists only the signed-in user's memberships; it does not grant tenant access. */
export async function GET() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { data, error } = await ctx.supabase.rpc('current_user_organisations');
  if (error || !data) return NextResponse.json({ error: 'Unable to load organisations.' }, { status: 503 });
  return NextResponse.json({ organisations: data }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Stores an untrusted selector. Operational routes must still enforce tenant RLS. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const ctx = await getAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  const parsed = selectorSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid organisation.' }, { status: 400 });
  const resolved = await resolveOrganisationContext(ctx.supabase, parsed.data.slug);
  if (resolved.status !== 'active') {
    return NextResponse.json({ error: 'Organisation unavailable.' }, { status: resolved.status === 'error' ? 503 : 403 });
  }
  const response = NextResponse.json({ slug: resolved.slug }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set('campusfix-organisation', resolved.slug, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
