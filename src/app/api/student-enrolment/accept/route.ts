import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedContext } from '@/lib/supabase/server';

const schema = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/), studentId: z.string().trim().max(80), department: z.string().trim().max(120) });
export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await getAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Sign in with a verified account.' }, { status: 401 });
  let body: unknown; try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Enrolment code unavailable.' }, { status: 400 });
  const { data, error } = await ctx.supabase.rpc('accept_student_enrolment_token', { p_token: parsed.data.token, p_student_id: parsed.data.studentId || null, p_department: parsed.data.department || null });
  if (error || data !== 'ACCEPTED') return NextResponse.json({ error: 'Enrolment code unavailable or no longer valid.' }, { status: 403 });
  return NextResponse.json({ status: 'ACCEPTED' }, { headers: { 'Cache-Control': 'no-store' } });
}
