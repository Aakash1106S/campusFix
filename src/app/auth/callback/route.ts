import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSafeAuthRedirect } from '@/lib/auth/redirects';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next');
  const loginPath = next?.includes('portal=admin') ? '/admin/login' : '/student/login';

  if (!code) {
    return NextResponse.redirect(`${origin}${loginPath}?error=missing_verification_code`);
  }

  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}${loginPath}?error=setup_required`);
  }

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) {
    return NextResponse.redirect(`${origin}${loginPath}?error=verification_failed`);
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.redirect(`${origin}${loginPath}?error=session_unavailable`);
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .single();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}${loginPath}?error=profile_unavailable`);
  }

  if (profile && !profile.is_active) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}${loginPath}?error=account_disabled`);
  }

  const wantsAdmin = next === '/admin' || next?.startsWith('/admin/');
  let portal: 'ADMIN' | 'STUDENT' = 'STUDENT';
  if (wantsAdmin) {
    const { data: memberships } = await supabase.rpc('current_user_organisations');
    if (memberships?.some(m => m.organisation_status === 'ACTIVE' && m.membership_status === 'ACTIVE' && m.membership_role === 'ORG_ADMIN')) portal = 'ADMIN';
  }
  return NextResponse.redirect(new URL(getSafeAuthRedirect(portal, next), origin));
}
