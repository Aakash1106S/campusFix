import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedContext } from '@/lib/supabase/server';

const schema = z.object({
  slug: z.string().trim().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  studentId: z.string().trim().max(80),
  department: z.string().trim().max(120),
});
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await getAuthenticatedContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid membership request.' }, { status: 400 });
  const { data, error } = await ctx.supabase.rpc('request_student_membership', {
    p_slug: parsed.data.slug, p_student_id: parsed.data.studentId || null, p_department: parsed.data.department || null,
  });
  if (error) return NextResponse.json({ error: 'Unable to submit your request.' }, { status: 400 });
  if (data === 'RATE_LIMITED') return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
  return NextResponse.json({ message: 'If the organisation accepts requests, an administrator can review yours.' });
}
