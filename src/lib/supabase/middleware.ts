import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/types/database.types';
import { getSupabasePublicConfig } from '@/lib/env';

const STUDENT_PROTECTED_PREFIXES = [
  '/dashboard',
  '/report',
  '/my-reports',
  '/issues',
  '/profile',
];

const ADMIN_PROTECTED_PREFIXES = ['/admin'];
const AUTH_PAGES = ['/login', '/register'];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const isStudentRoute = matchesPrefix(pathname, STUDENT_PROTECTED_PREFIXES);
  const isAdminRoute = matchesPrefix(pathname, ADMIN_PROTECTED_PREFIXES);
  const isAuthPage = matchesPrefix(pathname, AUTH_PAGES);

  const config = getSupabasePublicConfig();
  if (!config) {
    if (isStudentRoute || isAdminRoute) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/login';
      redirectUrl.searchParams.set('error', 'setup_required');
      return NextResponse.redirect(redirectUrl);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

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
        response = NextResponse.next({ request });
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
      loginUrl.pathname = '/login';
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
      loginUrl.pathname = '/login';
      loginUrl.searchParams.set('error', 'account_disabled');
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const role = profile?.role ?? 'STUDENT';

  if (isAdminRoute && role !== 'ADMIN') {
    const denyUrl = request.nextUrl.clone();
    denyUrl.pathname = '/dashboard';
    denyUrl.searchParams.set('error', 'admin_only');
    return NextResponse.redirect(denyUrl);
  }

  if (isAuthPage) {
    const destUrl = request.nextUrl.clone();
    destUrl.pathname = role === 'ADMIN' ? '/admin/dashboard' : '/dashboard';
    destUrl.search = '';
    return NextResponse.redirect(destUrl);
  }

  return response;
}
