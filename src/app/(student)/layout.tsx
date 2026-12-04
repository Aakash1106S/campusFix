import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Building2,
  LayoutDashboard,
  PlusCircle,
  FileText,
  User,
  Shield,
} from 'lucide-react';
import { getAuthenticatedContext, getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { NotificationBell } from '@/components/shared/notification-bell';
import { LogoutButton } from '@/components/shared/logout-button';

export const dynamic = 'force-dynamic';

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/student/login');
  }
  const tenant = await getTenantAuthenticatedContext();

  const { data: memberships, error: membershipError } =
    await ctx.supabase.rpc('current_user_organisations');

  if (membershipError || !memberships) {
    redirect('/student/login?error=access_unavailable');
  }

  const hasStudentMembership = memberships.some(
    m => m.membership_role === 'STUDENT' &&
         m.membership_status === 'ACTIVE' &&
         m.organisation_status === 'ACTIVE'
  );

  const hasAdminMembership = memberships.some(
    m => m.membership_role === 'ORG_ADMIN'
  );

  if (!hasStudentMembership) {
    const owner = await ctx.supabase.rpc('is_platform_owner');

    if (owner.error) {
      redirect('/student/login?error=access_unavailable');
    }

    if (hasAdminMembership || owner.data === true) {
      redirect('/student/login?error=student_only');
    }
  }

  if (tenant && tenant.organisation.role !== 'STUDENT') {
    redirect('/student/login?error=student_only');
  }

  return (
    <div className="flex min-h-screen flex-col bg-civic-canvas">
      <header className="sticky top-0 z-40 border-b border-civic-border/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1480px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0f2f63] text-white shadow-sm">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <span className="block text-lg font-medium leading-none tracking-[-0.045em] text-civic-heavy">
                  CampusFix
                </span>
                <span className="mt-1 block text-[9px] font-medium uppercase tracking-[0.16em] text-civic-subtle">
                  Student portal
                </span>
              </div>
            </Link>

            <nav aria-label="Student navigation" className="hidden items-center gap-0.5 xl:flex">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium text-civic-subtle transition-colors hover:bg-[#f1f4f9] hover:text-civic-heavy"
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              <Link
                href="/report"
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium text-civic-subtle transition-colors hover:bg-[#f1f4f9] hover:text-civic-heavy"
              >
                <PlusCircle className="h-4 w-4" />
                Report Issue
              </Link>
              <Link
                href="/my-reports"
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium text-civic-subtle transition-colors hover:bg-[#f1f4f9] hover:text-civic-heavy"
              >
                <FileText className="h-4 w-4" />
                My Reports
              </Link>
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium text-civic-subtle transition-colors hover:bg-[#f1f4f9] hover:text-civic-heavy"
              >
                <User className="h-4 w-4" />
                Profile
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {tenant?.organisation.role === 'ORG_ADMIN' && (
              <Link
                href="/admin/dashboard"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin Console
              </Link>
            )}
            <NotificationBell role={tenant?.organisation.role === 'ORG_ADMIN' ? 'ADMIN' : 'STUDENT'} organisationSlug={tenant?.organisation.slug} />
            <div className="hidden sm:block text-right">
              <p className="max-w-32 truncate text-xs font-semibold leading-tight text-civic-heavy">
                {ctx.profile.full_name}
              </p>
              <p className="text-[11px] text-civic-subtle">{tenant?.organisation.role === 'ORG_ADMIN' ? 'ADMIN' : 'STUDENT'}</p>
            </div>
            <LogoutButton variant="outline" redirectTo="/student/login" />
          </div>
        </div>

        {/* Mobile navigation strip */}
        <nav aria-label="Student navigation" className="flex items-center justify-around border-t border-civic-border/80 bg-white px-2 py-2 text-xs font-medium text-civic-subtle xl:hidden">
          <Link href="/dashboard" className="rounded-full px-2.5 py-1.5 hover:bg-slate-50 hover:text-civic-heavy">
            Dashboard
          </Link>
          <Link href="/report" className="rounded-full bg-blue-50 px-3 py-1.5 font-semibold text-civic-blue">
            + Report
          </Link>
          <Link href="/my-reports" className="rounded-full px-2.5 py-1.5 hover:bg-slate-50 hover:text-civic-heavy">
            My Reports
          </Link>
          <Link href="/profile" className="rounded-full px-2.5 py-1.5 hover:bg-slate-50 hover:text-civic-heavy">
            Profile
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-6 sm:py-7 lg:px-8">
        {children}
      </main>
    </div>
  );
}
