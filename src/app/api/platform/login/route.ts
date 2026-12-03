import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const schema = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(72) });
export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Enter valid credentials.' }, { status: 400 });
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: 'Sign-in unavailable.' }, { status: 503 });
  const { data, error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error || !data.user?.email_confirmed_at) return NextResponse.json({ error: 'Invalid credentials or account unavailable.' }, { status: 401 });
  const owner = await supabase.rpc('is_platform_owner');
  if (owner.error || owner.data !== true) {
    await supabase.auth.signOut();
    return NextResponse.json({ error: 'Invalid credentials or account unavailable.' }, { status: 403 });
  }
  return NextResponse.json({ ok: true });
}
