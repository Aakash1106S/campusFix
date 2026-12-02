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
import { getAuthenticatedContext } from '@/lib/supabase/server';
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
    redirect('/login');
  }

  return (
    <div className="min-h-screen flex flex-col bg-civic-canvas">
      <header className="sticky top-0 z-40 border-b border-civic-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-civic-blue text-white shadow-sm">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight text-civic-heavy block leading-none">
                  CampusFix
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-civic-cyan">
                  Kalvium Student Portal
                </span>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-civic-subtle hover:bg-slate-100 hover:text-civic-heavy transition-colors"
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>
              <Link
                href="/report"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-civic-subtle hover:bg-slate-100 hover:text-civic-heavy transition-colors"
              >
                <PlusCircle className="h-4 w-4" />
                Report Issue
              </Link>
              <Link
                href="/my-reports"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-civic-subtle hover:bg-slate-100 hover:text-civic-heavy transition-colors"
              >
                <FileText className="h-4 w-4" />
                My Reports
              </Link>
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-civic-subtle hover:bg-slate-100 hover:text-civic-heavy transition-colors"
              >
                <User className="h-4 w-4" />
                Profile
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {ctx.profile.role === 'ADMIN' && (
              <Link
                href="/admin/dashboard"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition-colors"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin Console
              </Link>
            )}
            <NotificationBell role={ctx.profile.role} />
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-civic-heavy leading-tight">
                {ctx.profile.full_name}
              </p>
              <p className="text-[11px] text-civic-subtle">{ctx.profile.role}</p>
            </div>
            <LogoutButton variant="outline" />
          </div>
        </div>

        {/* Mobile navigation strip */}
        <div className="flex md:hidden items-center justify-around border-t border-civic-border bg-white px-2 py-1.5 text-xs font-medium text-civic-subtle">
          <Link href="/dashboard" className="px-2 py-1 hover:text-civic-heavy">
            Dashboard
          </Link>
          <Link href="/report" className="px-2 py-1 text-civic-blue font-semibold">
            + Report
          </Link>
          <Link href="/my-reports" className="px-2 py-1 hover:text-civic-heavy">
            My Reports
          </Link>
          <Link href="/profile" className="px-2 py-1 hover:text-civic-heavy">
            Profile
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
