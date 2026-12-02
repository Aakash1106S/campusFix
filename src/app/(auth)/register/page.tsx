import React from 'react';
import Link from 'next/link';
import { Building2, Sparkles, CheckCircle2, MailCheck } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/env';
import { RegisterForm } from '@/components/auth/register-form';

export default function RegisterPage() {
  const supabaseConfigured = isSupabaseConfigured();

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Institutional Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-civic-heavy p-10 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(37,99,235,0.22),transparent_60%)]" />
        <div className="relative z-10 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-civic-blue text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight block">CampusFix</span>
              <span className="text-xs text-cyan-300 font-medium">Kalvium Student Onboarding</span>
            </div>
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Open Student Registration</span>
          </div>
          <h2 className="text-3xl font-bold tracking-tight leading-tight">
            Help keep Kalvium campus spaces running smoothly.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Register with any valid email address, verify your account, and submit infrastructure reports in under 60 seconds.
          </p>
          <ul className="space-y-3 text-xs text-slate-300 pt-2">
            <li className="flex items-center gap-2.5">
              <MailCheck className="h-4 w-4 text-civic-cyan shrink-0" />
              <span>Email verification ensures authentic student notifications</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-civic-cyan shrink-0" />
              <span>Track every status milestone and verify final repairs</span>
            </li>
          </ul>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Administrator accounts are provisioned strictly by authorized campus operators.
        </div>
      </div>

      {/* Right Form */}
      <div className="flex items-center justify-center bg-civic-canvas p-6 sm:p-10">
        <RegisterForm supabaseConfigured={supabaseConfigured} />
      </div>
    </div>
  );
}
