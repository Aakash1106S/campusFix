'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Lock, Mail, AlertCircle, ArrowRight, Loader2, CheckCircle2 } from 'lucide-react';
import { loginSchema, type LoginInput } from '@/lib/validations/auth';
import { getSafeAuthRedirect } from '@/lib/auth/redirects';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface LoginFormProps {
  supabaseConfigured: boolean;
  portal: 'STUDENT' | 'ADMIN';
}

const ERROR_MESSAGES: Record<string, string> = {
  setup_required:
    'Supabase credentials are not configured yet in .env.local. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to enable live sign-in.',
  verification_failed: 'Email verification link expired or invalid. Please request a new verification or sign in again.',
  missing_verification_code: 'Invalid verification callback request.',
  session_unavailable: 'Could not establish session after verification. Please sign in.',
  profile_unavailable: 'The account profile could not be verified. Contact campus administration.',
  account_disabled: 'This account has been deactivated by a campus administrator.',
  admin_only: 'This account does not have administrator access.',
  student_only: 'This account does not have student portal access. Please use the appropriate administrator portal.',
  access_unavailable: 'Unable to verify your account permissions. Please try again.',
};

export function LoginForm({ supabaseConfigured, portal }: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const urlError = searchParams.get('error');
  const verifiedParam = searchParams.get('verified');
  const resetParam = searchParams.get('reset');
  const inviteParam = searchParams.get('invite');

  const [serverError, setServerError] = useState<string | null>(
    urlError ? ERROR_MESSAGES[urlError] || 'Authentication error occurred.' : null
  );
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginInput) {
    setServerError(null);

    if (!supabaseConfigured) {
      setServerError(ERROR_MESSAGES.setup_required);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, portal }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setServerError(result.error || 'Unable to sign in. Please try again.');
        setSubmitting(false);
        return;
      }

      router.push(getSafeAuthRedirect(portal, nextParam));
      router.refresh();
    } catch (error) {
      console.error('Authentication request failed:', error);
      setServerError('Unexpected network error during sign-in. Please try again.');
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-[440px] space-y-6 rounded-[28px] border border-civic-border bg-white p-6 shadow-[0_24px_70px_-45px_rgba(15,47,99,0.38)] sm:p-9">
      <div className="space-y-2">
        <Link href="/" className="inline-flex items-center gap-2.5 text-civic-heavy">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-civic-blue text-white">
            <Building2 className="h-4 w-4" />
          </div>
          <span className="text-lg font-bold tracking-tight">CampusFix</span>
        </Link>
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-civic-blue">
          {portal === 'ADMIN' ? 'Administrator portal' : 'Student portal'}
        </p>
        <h1 className="text-3xl font-medium tracking-[-0.055em] text-civic-heavy">
          {portal === 'ADMIN' ? 'Administrator sign in' : 'Sign in to CampusFix'}
        </h1>
        <p className="text-sm leading-6 text-civic-subtle">
          {portal === 'ADMIN'
            ? 'Secure access for authorized campus administrators.'
            : 'Access your reports, updates and campus services.'}
        </p>
      </div>

      {!supabaseConfigured && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Supabase Not Configured Locally</p>
            <p className="mt-0.5">
              Copy <code className="font-mono">.env.example</code> to <code className="font-mono">.env.local</code> and add your Supabase URL and keys to authenticate.
            </p>
          </div>
        </div>
      )}

      {verifiedParam === '1' && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 flex items-start gap-2.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>Your email has been verified. You may now sign in.</span>
        </div>
      )}

      {resetParam === '1' && (
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>Your password has been updated. Sign in with your new password.</span>
        </div>
      )}

      {portal === 'ADMIN' && inviteParam === 'accepted' && (
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>Your administrator account is ready. Sign in with your new password.</span>
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 flex items-start gap-2.5"
        >
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-sm font-medium text-civic-heavy">
            Email address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="pl-10"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p id="login-email-error" className="text-xs text-rose-600">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-sm font-medium text-civic-heavy">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              className="pl-10"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              {...register('password')}
            />
          </div>
          {errors.password && (
            <p id="login-password-error" className="text-xs text-rose-600">{errors.password.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full gap-2" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Signing in...
            </>
          ) : (
            <>
              Sign In
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </form>

      <div className="text-center text-sm">
        <Link
          href={`/forgot-password?portal=${portal === 'ADMIN' ? 'admin' : 'student'}`}
          className="font-semibold text-civic-blue hover:underline"
        >
          Forgot your password?
        </Link>
      </div>

      <div className="border-t border-civic-border pt-5 text-center text-sm text-civic-subtle">
        {portal === 'ADMIN' ? (
          <>
            Not an administrator?{' '}
            <Link href="/student/login" className="font-semibold text-civic-blue hover:underline">
              Go to the student portal
            </Link>
          </>
        ) : (
          <>
            New to CampusFix?{' '}
            <Link href="/student/register" className="font-semibold text-civic-blue hover:underline">
              Create a student account
            </Link>
            <span className="mx-2 text-civic-border">·</span>
            <Link href="/admin/login" className="font-semibold text-civic-blue hover:underline">
              Administrator portal
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
