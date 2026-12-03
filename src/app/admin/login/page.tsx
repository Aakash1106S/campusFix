import React, { Suspense } from 'react';
import Link from 'next/link';
import { Building2, Fingerprint, LockKeyhole, ShieldCheck } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/env';
import { LoginForm } from '@/components/auth/login-form';

export default function AdminLoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#07152e] px-5 py-12 text-white sm:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_16%_12%,rgba(37,99,235,0.28),transparent_34%),radial-gradient(circle_at_88%_82%,rgba(6,182,212,0.13),transparent_32%)]" />
      <div className="pointer-events-none absolute -right-36 -top-32 h-[520px] w-[520px] rounded-full border border-white/[0.06]" />
      <div className="pointer-events-none absolute -right-12 -top-8 h-[280px] w-[280px] rounded-full border border-white/[0.06]" />

      <div className="relative z-10 grid w-full max-w-5xl items-center gap-12 lg:grid-cols-[1fr_440px]">
        <section className="hidden max-w-xl space-y-8 lg:block">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/15 text-blue-200 ring-1 ring-blue-300/20">
              <Building2 className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-xl font-semibold tracking-tight">CampusFix</span>
              <span className="block text-xs text-blue-200/65">Campus operations platform</span>
            </span>
          </Link>
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-300/15 bg-blue-400/[0.08] px-3 py-1.5 text-xs font-medium text-blue-100">
              <ShieldCheck className="h-4 w-4" />
              Authorized administrators only
            </div>
            <h1 className="text-5xl font-semibold leading-[1.08] tracking-[-0.055em]">
              Campus operations,
              <span className="block text-blue-300">under control.</span>
            </h1>
            <p className="max-w-md text-base leading-7 text-slate-300/75">
              Review reports, coordinate campus response, and keep every resolution accountable.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-300/60">
            <LockKeyhole className="h-4 w-4 text-blue-300" />
            Access is verified against your active administrator profile.
          </div>
        </section>

        <section className="w-full">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link href="/" className="inline-flex items-center gap-2.5 font-semibold">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/15 text-blue-200">
                <Building2 className="h-4 w-4" />
              </span>
              CampusFix
            </Link>
            <span className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-medium text-blue-100/70">
              Administrator portal
            </span>
          </div>
          <div className="mb-4 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-blue-200/75 lg:hidden">
            <Fingerprint className="h-4 w-4" />
            Secure administrator sign in
          </div>
          <Suspense fallback={<div className="text-sm text-slate-300">Loading secure sign-in…</div>}>
            <LoginForm supabaseConfigured={isSupabaseConfigured()} portal="ADMIN" />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
