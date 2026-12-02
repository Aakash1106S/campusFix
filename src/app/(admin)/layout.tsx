import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { AdminSidebar } from '@/components/admin/admin-sidebar';
import { NotificationBell } from '@/components/shared/notification-bell';
import { LogoutButton } from '@/components/shared/logout-button';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login');
  }
  if (ctx.profile.role !== 'ADMIN') {
    redirect('/dashboard?error=admin_only');
  }

  return (
    <div className="min-h-screen bg-civic-canvas">
      <div className="flex min-h-screen min-w-0 flex-col xl:pl-64">
        <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-civic-border/80 bg-white/90 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="xl:hidden">
              <AdminSidebar />
            </div>
            <div className="hidden xl:block">
              <AdminSidebar />
            </div>
            <span className="hidden text-xs font-medium uppercase tracking-[0.16em] text-civic-subtle sm:inline">
              Campus operations
            </span>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell role="ADMIN" />
            <div className="hidden sm:block text-right">
              <p className="max-w-32 truncate text-xs font-semibold leading-tight text-civic-heavy">
                {ctx.profile.full_name}
              </p>
              <p className="text-[11px] font-semibold text-civic-blue">ADMIN</p>
            </div>
            <LogoutButton variant="outline" />
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 sm:p-6 xl:p-7 2xl:p-8">{children}</main>
      </div>
    </div>
  );
}
