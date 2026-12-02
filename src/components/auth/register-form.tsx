'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Building2,
  Mail,
  Lock,
  User,
  BadgeInfo,
  Phone,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { registerSchema, type RegisterInput } from '@/lib/validations/auth';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface RegisterFormProps {
  supabaseConfigured: boolean;
}

export function RegisterForm({ supabaseConfigured }: RegisterFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [verificationEmailSent, setVerificationEmailSent] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  async function onSubmit(values: RegisterInput) {
    setServerError(null);

    if (!supabaseConfigured) {
      setServerError(
        'Supabase credentials are not configured in .env.local yet. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY first.'
      );
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setServerError('Supabase client is unavailable.');
      return;
    }

    setSubmitting(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { data, error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          emailRedirectTo: origin ? `${origin}/auth/callback` : undefined,
          data: {
            full_name: values.fullName,
            student_id_number: values.studentIdNumber || null,
            phone_number: values.phoneNumber || null,
          },
        },
      });

      if (error) {
        setServerError(error.message);
        setSubmitting(false);
        return;
      }

      // If email confirmation is active in Supabase Auth, session will be null until user clicks verification link.
      if (!data.session) {
        setVerificationEmailSent(values.email);
        setSubmitting(false);
        return;
      }

      // Update optional profile metadata if session was auto-confirmed
      if (data.user) {
        await supabase
          .from('profiles')
          .update({
            full_name: values.fullName,
            student_id_number: values.studentIdNumber || null,
            phone_number: values.phoneNumber || null,
          })
          .eq('id', data.user.id);
      }

      router.push('/dashboard');
      router.refresh();
    } catch {
      setServerError('Unexpected network error while creating account.');
      setSubmitting(false);
    }
  }

  if (verificationEmailSent) {
    return (
      <div className="w-full max-w-[440px] space-y-5 rounded-[28px] border border-emerald-200 bg-white p-7 shadow-[0_24px_70px_-45px_rgba(15,47,99,0.38)] sm:p-9">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-medium tracking-[-0.04em] text-civic-heavy">Verify your email address</h2>
          <p className="text-sm text-civic-subtle leading-relaxed">
            We sent a verification link to{' '}
            <span className="font-semibold text-civic-heavy">{verificationEmailSent}</span>. Click
            the link in your inbox to activate your Kalvium CampusFix Student account.
          </p>
        </div>
        <div className="rounded-lg bg-slate-50 border border-civic-border p-3 text-xs text-civic-subtle">
          Check your spam folder if you do not see the email within a few minutes.
        </div>
        <Link href="/login" className="block">
          <Button variant="outline" className="w-full">
            Back to Sign In
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[440px] space-y-5 rounded-[28px] border border-civic-border bg-white p-6 shadow-[0_24px_70px_-45px_rgba(15,47,99,0.38)] sm:p-9">
      <div className="space-y-1.5">
        <Link href="/" className="inline-flex items-center gap-2.5 text-civic-heavy lg:hidden">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-civic-blue text-white">
            <Building2 className="h-4 w-4" />
          </div>
          <span className="text-lg font-bold tracking-tight">CampusFix</span>
        </Link>
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-civic-blue">Get started</p>
        <h1 className="text-3xl font-medium tracking-[-0.055em] text-civic-heavy">
          Student Registration
        </h1>
        <p className="text-sm leading-6 text-civic-subtle">
          Create your student account to report and follow campus issues.
        </p>
      </div>

      {!supabaseConfigured && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Supabase Not Configured Locally</p>
            <p className="mt-0.5">
              Configure <code className="font-mono">.env.local</code> before testing live sign-up.
            </p>
          </div>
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

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
        <div className="space-y-1">
          <label htmlFor="fullName" className="block text-sm font-medium text-civic-heavy">
            Full Name
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
            <Input
              id="fullName"
              placeholder="Aarav Sharma"
              className="pl-10"
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'register-name-error' : undefined}
              {...register('fullName')}
            />
          </div>
          {errors.fullName && (
            <p id="register-name-error" className="text-xs text-rose-600">{errors.fullName.message}</p>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor="email" className="block text-sm font-medium text-civic-heavy">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="aarav@example.com"
              className="pl-10"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'register-email-error' : undefined}
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p id="register-email-error" className="text-xs text-rose-600">{errors.email.message}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="studentIdNumber" className="block text-xs font-medium text-civic-heavy">
              Student ID (Optional)
            </label>
            <div className="relative">
              <BadgeInfo className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
              <Input
                id="studentIdNumber"
                placeholder="KLV-2026-041"
                className="pl-9 font-mono text-xs"
                {...register('studentIdNumber')}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="phoneNumber" className="block text-xs font-medium text-civic-heavy">
              Phone (Optional)
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
              <Input
                id="phoneNumber"
                placeholder="+91 98765 43210"
                className="pl-9 text-xs"
                {...register('phoneNumber')}
              />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="password" className="block text-sm font-medium text-civic-heavy">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              className="pl-10"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'register-password-error' : undefined}
              {...register('password')}
            />
          </div>
          {errors.password && (
            <p id="register-password-error" className="text-xs text-rose-600">{errors.password.message}</p>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-civic-heavy">
            Confirm Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Repeat password"
              className="pl-10"
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={errors.confirmPassword ? 'register-confirm-error' : undefined}
              {...register('confirmPassword')}
            />
          </div>
          {errors.confirmPassword && (
            <p id="register-confirm-error" className="text-xs text-rose-600">{errors.confirmPassword.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full gap-2" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating account...
            </>
          ) : (
            <>
              Register Student Account
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </form>

      <div className="border-t border-civic-border pt-5 text-center text-sm text-civic-subtle">
        Already registered?{' '}
        <Link href="/login" className="font-semibold text-civic-blue hover:underline">
          Sign in instead
        </Link>
      </div>
    </div>
  );
}
