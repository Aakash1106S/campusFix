import React, { Suspense } from 'react';
import Link from 'next/link';
import { Building2, ShieldCheck, Lock, CheckCircle2 } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/env';
import { LoginForm } from '@/components/auth/login-form';

export default function LoginPage() {
  const supabaseConfigured = isSupabaseConfigured();

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Institutional Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-civic-heavy p-10 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(6,182,212,0.18),transparent_55%)]" />
        <div className="relative z-10 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-civic-blue text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight block">CampusFix</span>
              <span className="text-xs text-cyan-300 font-medium">Kalvium Operations Portal</span>
            </div>
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Strict Role-Isolated Access</span>
          </div>
          <h2 className="text-3xl font-bold tracking-tight leading-tight">
            Report it. Track it. Fix it.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Centralized campus infrastructure management with atomic ticket tracking, private evidence storage, and accountable admin resolution workflows.
          </p>
          <ul className="space-y-3 text-xs text-slate-300 pt-2">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-civic-cyan shrink-0" />
              <span>Real-time lifecycle tracking from submission to resolution</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-civic-cyan shrink-0" />
              <span>Private damage photography served via signed URLs</span>
            </li>
          </ul>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Kalvium Campus Infrastructure Platform • Two-Role Zero-Trust Architecture
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex items-center justify-center bg-civic-canvas p-6 sm:p-10">
        <Suspense fallback={<div className="text-sm text-civic-subtle">Loading sign-in...</div>}>
          <LoginForm supabaseConfigured={supabaseConfigured} />
        </Suspense>
      </div>
    </div>
  );
}
