import React, { Suspense } from 'react';
import Link from 'next/link';
import { Building2, ShieldCheck, Lock, CheckCircle2 } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/env';
import { LoginForm } from '@/components/auth/login-form';

export default function LoginPage() {
  const supabaseConfigured = isSupabaseConfigured();

  return (
    <div className="grid min-h-screen bg-civic-canvas lg:grid-cols-[1.05fr_0.95fr]">
      {/* Left Institutional Panel */}
      <div className="relative hidden min-h-screen flex-col justify-between overflow-hidden bg-[#0f2f63] p-10 text-white lg:flex xl:p-14">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(87,144,230,0.28),transparent_48%),radial-gradient(circle_at_bottom_left,rgba(11,110,151,0.25),transparent_46%)]" />
        <div className="absolute -bottom-36 -right-32 h-[540px] w-[540px] rounded-full border border-white/10" />
        <div className="absolute -bottom-16 -right-12 h-[360px] w-[360px] rounded-full border border-white/10" />
        <div className="relative z-10 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-white ring-1 ring-white/15">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-xl font-medium tracking-[-0.04em]">CampusFix</span>
              <span className="text-xs font-medium text-blue-200">Campus operations, made clearer</span>
            </div>
          </Link>
        </div>

        <div className="relative z-10 max-w-xl space-y-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-2 text-xs font-medium text-blue-100">
            <ShieldCheck className="h-3.5 w-3.5 text-[#9ec2ff]" />
            <span>Secure access for students and administrators</span>
          </div>
          <h2 className="max-w-lg text-5xl font-medium leading-[1.02] tracking-[-0.065em] xl:text-6xl">
            Every campus improvement starts with a report.
          </h2>
          <p className="max-w-lg text-base leading-7 text-blue-100/75">
            Pick up where you left off. Follow reports, updates and resolutions in one trusted place.
          </p>
          <ul className="space-y-4 pt-2 text-sm text-blue-50/85">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9ec2ff]" />
              <span>Follow each report from review through resolution</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 shrink-0 text-[#9ec2ff]" />
              <span>Keep attached photos private and protected</span>
            </li>
          </ul>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-blue-100/55">
          <span className="h-1.5 w-1.5 rounded-full bg-[#9ec2ff]" />
          Report it. Track it. Fix it.
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex min-h-screen items-center justify-center bg-[#f4f4f4] p-5 sm:p-10">
        <Suspense fallback={<div className="text-sm text-civic-subtle">Loading sign-in...</div>}>
          <LoginForm supabaseConfigured={supabaseConfigured} portal="STUDENT" />
        </Suspense>
      </div>
    </div>
  );
}
