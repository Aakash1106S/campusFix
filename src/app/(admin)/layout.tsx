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
      <div className="lg:pl-[280px] flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-civic-border bg-white/95 px-4 sm:px-6 lg:px-8 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <AdminSidebar />
            </div>
            <div className="hidden lg:block">
              <AdminSidebar />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider text-civic-subtle">
              Kalvium Facilities Operations Command
            </span>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell role="ADMIN" />
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-civic-heavy leading-tight">
                {ctx.profile.full_name}
              </p>
              <p className="text-[11px] font-semibold text-civic-blue">ADMIN</p>
            </div>
            <LogoutButton variant="outline" />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
