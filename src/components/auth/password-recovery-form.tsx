'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowRight, CheckCircle2, LockKeyhole, Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function PasswordRecoveryForm({ mode }: { mode: 'request' | 'update' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const portal = searchParams.get('portal') === 'admin' ? 'admin' : 'student';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mounted || submitting) return;
    setErrorMessage(null);

    if (mode === 'update' && password !== confirmation) {
      setErrorMessage('The passwords do not match.');
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setErrorMessage('Password recovery is not configured. Please try again later.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'request') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(`/reset-password?portal=${portal}`)}`,
        });
        if (error) {
          setErrorMessage(error.message);
          setSubmitting(false);
          return;
        }
        setComplete(true);
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrorMessage(error.message);
          setSubmitting(false);
          return;
        }
        router.replace(portal === 'admin' ? '/admin/login?reset=1' : '/student/login?reset=1');
        router.refresh();
      }
    } catch (error) {
      console.error('Password recovery request failed:', error);
      setErrorMessage('A network error interrupted password recovery. Please try again.');
      setSubmitting(false);
    }
  }

  const backHref = portal === 'admin' ? '/admin/login' : '/student/login';

  if (complete) {
    return (
      <div className="w-full max-w-md space-y-5 rounded-3xl border border-civic-border bg-white p-7 shadow-xl sm:p-9">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" />
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-civic-heavy">Check your inbox</h1>
          <p className="text-sm leading-6 text-civic-subtle">
            If an account exists for that email, we sent a password reset link. Follow it to set a
            new password. You can close this page.
          </p>
        </div>
        <Link href={backHref} className="block">
          <Button variant="outline" className="w-full">Back to sign in</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md space-y-6 rounded-3xl border border-civic-border bg-white p-7 shadow-xl sm:p-9">
      <div className="space-y-2">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-civic-heavy">
          CampusFix
        </Link>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-blue">
          {mode === 'request' ? 'Account recovery' : 'Choose a new password'}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-civic-heavy">
          {mode === 'request' ? 'Forgot your password?' : 'Reset your password'}
        </h1>
        <p className="text-sm leading-6 text-civic-subtle">
          {mode === 'request'
            ? 'Enter the email address associated with your account and we will send a secure reset link.'
            : 'Use a strong password that you have not used for another account.'}
        </p>
      </div>

      {errorMessage && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset disabled={!mounted || submitting} className="space-y-4">
        {mode === 'request' ? (
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-medium text-civic-heavy">Email address</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="pl-10"
              />
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <label htmlFor="password" className="text-sm font-medium text-civic-heavy">New password</label>
              <div className="relative">
                <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="confirmation" className="text-sm font-medium text-civic-heavy">Confirm new password</label>
              <Input
                id="confirmation"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </div>
          </>
        )}
        <Button type="submit" className="w-full gap-2" disabled={!mounted || submitting}>
          {submitting ? 'Please wait…' : mode === 'request' ? 'Send reset link' : 'Update password'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </Button>
        </fieldset>
      </form>

      <p className="text-center text-sm text-civic-subtle">
        Remember your password?{' '}
        <Link href={backHref} className="font-semibold text-civic-blue hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
