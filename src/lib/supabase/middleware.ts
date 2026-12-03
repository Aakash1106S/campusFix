import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/types/database.types';
import { getSupabasePublicConfig } from '@/lib/env';

const STUDENT_PROTECTED_PREFIXES = [
  '/student',
  '/dashboard',
  '/report',
  '/my-reports',
  '/issues',
  '/profile',
  '/join',
];

const ADMIN_PROTECTED_PREFIXES = ['/admin'];
const STUDENT_LOGIN_PATHS = ['/login', '/register', '/student/login', '/student/register'];
const ADMIN_INVITATION_PATHS = ['/admin/register', '/admin/invite/accept', '/admin/invitation'];
const AUTH_PAGES = [
  ...STUDENT_LOGIN_PATHS,
  '/admin/login',
  ...ADMIN_INVITATION_PATHS,
  '/forgot-password',
  '/reset-password',
];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const isStudentAuthRoute =
    pathname === '/student/login' || pathname === '/student/register';
  const isStudentRoute =
    !isStudentAuthRoute && matchesPrefix(pathname, STUDENT_PROTECTED_PREFIXES);
  const isAdminLogin = pathname === '/admin/login';
  const isAdminInvitationAccept = ADMIN_INVITATION_PATHS.includes(pathname);
  const isAdminRoute =
    matchesPrefix(pathname, ADMIN_PROTECTED_PREFIXES) &&
    !isAdminLogin &&
    !isAdminInvitationAccept;
  const isAuthPage = AUTH_PAGES.includes(pathname);
  const createNextResponse = () => {
    const nextResponse = NextResponse.next({ request });
    if (isAdminInvitationAccept) {
      nextResponse.headers.set('Cache-Control', 'no-store');
      nextResponse.headers.set('Referrer-Policy', 'no-referrer');
    }
    return nextResponse;
  };

  const config = getSupabasePublicConfig();
  if (!config) {
    if (isStudentRoute || isAdminRoute) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = isAdminRoute ? '/admin/login' : '/student/login';
      redirectUrl.searchParams.set('error', 'setup_required');
      return NextResponse.redirect(redirectUrl);
    }
    return createNextResponse();
  }

  let response = createNextResponse();

  const supabase = createServerClient<Database>(config.url, config.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[]
      ) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = createNextResponse();
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  }) as unknown as SupabaseClient<Database>;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email_confirmed_at) {
    if (isStudentRoute || isAdminRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = isAdminRoute ? '/admin/login' : '/student/login';
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .single();

  if (!profile || !profile.is_active) {
    if (isStudentRoute || isAdminRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = isAdminRoute ? '/admin/login' : '/student/login';
      loginUrl.searchParams.set('error', 'account_disabled');
      return NextResponse.redirect(loginUrl);
    }
    if (
      isAdminInvitationAccept ||
      pathname === '/forgot-password' ||
      pathname === '/reset-password'
    ) {
      return response;
    }
    if (isAuthPage) {
      if (request.nextUrl.searchParams.get('error') === 'account_disabled') {
        return response;
      }
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = isAdminLogin ? '/admin/login' : '/student/login';
      loginUrl.searchParams.set('error', 'account_disabled');
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  if (isAuthPage) {
    if (isAdminLogin) return response;

    if (
      isAdminInvitationAccept ||
      pathname === '/forgot-password' ||
      pathname === '/reset-password'
    ) {
      return response;
    }

    const destUrl = request.nextUrl.clone();
    destUrl.pathname = '/dashboard';
    destUrl.search = '';
    return NextResponse.redirect(destUrl);
  }

  return response;
}
