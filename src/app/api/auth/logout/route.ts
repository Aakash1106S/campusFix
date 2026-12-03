import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST() {
  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 });
  }

  const { error } = await supabase.auth.signOut();
  if (error) {
    return NextResponse.json({ error: 'Unable to end the current session.' }, { status: 500 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set('campusfix-organisation', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
