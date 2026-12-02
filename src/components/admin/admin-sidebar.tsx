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
  { href: '/admin/users', label: 'User Accounts', icon: Users },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-civic-heavy text-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <Link href="/admin/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-civic-blue text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight block leading-none">
                CampusFix
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-civic-cyan">
                Kalvium Admin Ops
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded p-1 text-slate-400 hover:text-white"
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
                    ? 'bg-civic-blue text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-civic-cyan')} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800 p-4 text-xs text-slate-400 space-y-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span>RLS &amp; Audit Enforcement Active</span>
        </div>
        <Link href="/dashboard" className="block text-cyan-300 hover:underline">
          Switch to Student Portal View →
        </Link>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed 280px sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:w-[280px] border-r border-slate-800">
        {navContent}
      </aside>

      {/* Mobile trigger button */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open admin menu"
        className="lg:hidden inline-flex items-center gap-1.5 rounded-lg border border-civic-border bg-white px-3 py-1.5 text-xs font-semibold text-civic-heavy"
      >
        <Menu className="h-4 w-4" />
        Menu
      </button>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[280px] max-w-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
