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

  if (!data.user.email_confirmed_at) {
    await supabase.auth.signOut({ scope: 'local' });
    return NextResponse.json(
      { error: 'Verify your email before signing in.' },
      { status: 403 }
    );
  }

  const { data: memberships, error: membershipError } =
    await supabase.rpc('current_user_organisations');

  if (membershipError || !memberships) {
    await supabase.auth.signOut({ scope: 'local' });
    return NextResponse.json(
      { error: 'Unable to verify organisation access.' },
      { status: 503 }
    );
  }

  const active = memberships.filter(
    m => m.organisation_status === 'ACTIVE' &&
         m.membership_status === 'ACTIVE'
  );

  const admins = active.filter(
    m => m.membership_role === 'ORG_ADMIN'
  );

  const students = active.filter(
    m => m.membership_role === 'STUDENT'
  );

  const isAdminPortal = parsed.data.portal === 'ADMIN';

  if (isAdminPortal && admins.length === 0) {
    await supabase.auth.signOut({ scope: 'local' });
    return NextResponse.json(
      { error: 'This account does not have administrator access.' },
      { status: 403 }
    );
  }

  if (!isAdminPortal && students.length === 0) {
    const owner = await supabase.rpc('is_platform_owner');

    if (owner.error) {
      await supabase.auth.signOut({ scope: 'local' });
      return NextResponse.json(
        { error: 'Unable to verify account permissions.' },
        { status: 503 }
      );
    }

    if (
      memberships.some(m => m.membership_role === 'ORG_ADMIN') ||
      owner.data === true
    ) {
      await supabase.auth.signOut({ scope: 'local' });
      return NextResponse.json(
        { error: 'This account does not have student portal access. Use the appropriate administrator portal.' },
        { status: 403 }
      );
    }
  }

  const eligible = isAdminPortal ? admins : students;

  const response = NextResponse.json({
    role: isAdminPortal ? 'ADMIN' : 'STUDENT'
  });

  if (eligible.length === 1) {
    response.cookies.set(
      'campusfix-organisation',
      eligible[0].slug,
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      }
    );
  } else {
    response.cookies.delete('campusfix-organisation');
  }

  return response;
}
