import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { loginSchema } from '@/lib/validations/auth';

const loginRequestSchema = loginSchema.extend({
  portal: z.enum(['STUDENT', 'ADMIN']),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = loginRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Enter a valid email address and password.' },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 });
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return NextResponse.json(
      { error: 'Invalid email or password, or email has not been verified.' },
      { status: 401 }
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: 'The account profile could not be verified. Contact campus administration.' },
      { status: 403 }
    );
  }

  if (!profile.is_active) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: 'This account has been deactivated by a campus administrator.' },
      { status: 403 }
    );
  }

  if (parsed.data.portal === 'ADMIN') {
    const { data: memberships, error: membershipError } = await supabase.rpc('current_user_organisations');
    const eligible = (memberships ?? []).filter(m => m.organisation_status === 'ACTIVE' && m.membership_status === 'ACTIVE' && m.membership_role === 'ORG_ADMIN');
    if (membershipError || eligible.length === 0) {
      await supabase.auth.signOut();
      return NextResponse.json({ error: 'This account does not have administrator access.' }, { status: 403 });
    }
    const response = NextResponse.json({ role: 'ADMIN' });
    if (eligible.length === 1) response.cookies.set('campusfix-organisation', eligible[0].slug, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  }
  return NextResponse.json({ role: 'STUDENT' });
}
