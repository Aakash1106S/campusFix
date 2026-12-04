'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  LayoutDashboard,
  ListChecks,
  CopyCheck,
  Tags,
  MapPinned,
  BarChart3,
  History,
  Users,
  Settings,
  Menu,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ADMIN_NAV = [
  { href: '/admin/dashboard', label: 'Command Center', icon: LayoutDashboard },
  { href: '/admin/issues', label: 'Issue Triage Queue', icon: ListChecks },
  { href: '/admin/duplicates', label: 'AI Duplicate Review', icon: CopyCheck },
  { href: '/admin/categories', label: 'Categories', icon: Tags },
  { href: '/admin/locations', label: 'Campus Locations', icon: MapPinned },
  { href: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/admin/audit', label: 'Audit Ledger', icon: History },
  { href: '/admin/users', label: 'Members', icon: Users },
  { href: '/admin/settings', label: 'Organisation Settings', icon: Settings },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full min-h-0 flex-col justify-between overflow-y-auto bg-[#0f2f63] text-white">
      <div>
        <div className="flex h-[72px] items-center justify-between border-b border-white/10 px-5">
          <Link href="/admin/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-white ring-1 ring-white/10">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-medium leading-none tracking-[-0.04em]">
                CampusFix
              </span>
              <span className="mt-1 block text-[9px] font-medium uppercase tracking-[0.16em] text-blue-200">
                Admin console
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="xl:hidden rounded p-1 text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1 p-3">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== '/admin/dashboard' && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-white/[0.12] text-white shadow-sm ring-1 ring-white/10'
                    : 'text-blue-100/70 hover:bg-white/[0.07] hover:text-white'
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-[#9ec2ff]' : 'text-blue-200/75')} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-white/10 p-4 text-xs text-blue-100/55">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span>RLS &amp; Audit Enforcement Active</span>
        </div>
        <Link href="/dashboard" className="block text-blue-200 transition-colors hover:text-white">
          Switch to Student Portal View →
        </Link>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed 256px sidebar */}
      <aside className="hidden xl:fixed xl:inset-y-0 xl:left-0 xl:z-40 xl:block xl:h-screen xl:w-64 bg-[#0f2f63] border-r border-white/10">
        {navContent}
      </aside>

      {/* Mobile trigger button */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open admin menu"
        aria-expanded={mobileOpen}
        aria-controls="admin-mobile-navigation"
        className="xl:hidden inline-flex items-center gap-1.5 rounded-lg border border-civic-border bg-white px-3 py-1.5 text-xs font-semibold text-civic-heavy"
      >
        <Menu className="h-4 w-4" />
        Menu
      </button>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          id="admin-mobile-navigation"
          role="dialog"
          aria-modal="true"
          aria-label="Administrator navigation"
          className="fixed inset-0 z-50 flex xl:hidden"
        >
          <button
            type="button"
            aria-label="Close navigation"
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-[280px] max-w-full bg-[#0f2f63]">{navContent}</div>
        </div>
      )}
    </>
  );
}
