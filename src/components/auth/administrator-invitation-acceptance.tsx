'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { getSupabasePublicConfig } from '@/lib/env';
import type { Database } from '@/types/database.types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type InviteState = 'loading' | 'ready' | 'invalid';

export function AdministratorInvitationAcceptance() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const invitationTokenRef = useRef<string | null>(searchParams.get('invitation'));
  const [invitationToken, setInvitationToken] = useState<string | null>(null);
  const [client, setClient] = useState<SupabaseClient<Database> | null>(null);
  const [inviteState, setInviteState] = useState<InviteState>('loading');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const storageKey = 'campusfix-admin-invitation-token';
    const token = invitationTokenRef.current ?? window.sessionStorage.getItem(storageKey);
    if (!token || !/^[0-9a-f]{64}$/.test(token)) {
      window.sessionStorage.removeItem(storageKey);
      setErrorMessage('This administrator invitation is invalid. Ask an administrator to send a new one.');
      setInviteState('invalid');
      return;
    }

    invitationTokenRef.current = token;
    setInvitationToken(token);
    window.sessionStorage.setItem(storageKey, token);
    window.history.replaceState(
      window.history.state,
      '',
      `/admin/register${window.location.hash}`
    );

    const config = getSupabasePublicConfig();
    if (!config) {
      setErrorMessage('Administrator invitations are not configured for this application.');
      setInviteState('invalid');
      return;
    }

    const inviteClient = createSupabaseClient<Database>(config.url, config.key, {
      auth: {
        flowType: 'implicit',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: false,
        storageKey: 'campusfix-admin-invitation',
      },
    });
    setClient(inviteClient);

    void Promise.all([
      inviteClient.auth.getSession(),
      fetch('/api/auth/invitation', {
        headers: { 'x-invitation-token': token },
      }),
    ]).then(async ([sessionResult, statusResponse]) => {
      window.history.replaceState(window.history.state, '', '/admin/register');
      const status = (await statusResponse.json()) as { status?: string; error?: string };
      if (!statusResponse.ok || status.status !== 'PENDING') {
        window.sessionStorage.removeItem(storageKey);
        setErrorMessage(status.error || 'This invitation is invalid, expired or already used.');
        setInviteState('invalid');
        return;
      }
      if (sessionResult.error || !sessionResult.data.session?.access_token) {
        window.sessionStorage.removeItem(storageKey);
        setErrorMessage('Verify your invitation using the link in your email, then try again.');
        setInviteState('invalid');
        return;
      }

      setInviteState('ready');
    }).catch((error: unknown) => {
      console.error('Administrator invitation verification failed:', error);
      setErrorMessage('A network error interrupted invitation verification. Please try again.');
      setInviteState('invalid');
    });

  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!client || !invitationToken) {
      setErrorMessage('The invitation session could not be established.');
      return;
    }
    if (password !== confirmation) {
      setErrorMessage('The passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const {
        data: { session },
        error: sessionError,
      } = await client.auth.getSession();
      if (sessionError || !session) {
        setErrorMessage('This invitation has expired. Ask an administrator to send a new one.');
        setInviteState('invalid');
        return;
      }

      const response = await fetch('/api/auth/invitation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ invitationToken, password }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(result.error || 'Could not complete the administrator invitation.');
        if ([403, 404, 409, 410].includes(response.status)) {
          window.sessionStorage.removeItem('campusfix-admin-invitation-token');
          setInviteState('invalid');
        }
        return;
      }

      window.sessionStorage.removeItem('campusfix-admin-invitation-token');
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) {
        console.error('Could not clear the invitation session:', signOutError);
      }
      router.replace('/admin/login?invite=accepted');
      router.refresh();
    } catch (error) {
      console.error('Administrator invitation acceptance failed:', error);
      setErrorMessage('A network error interrupted account setup. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="w-full max-w-md space-y-6 rounded-3xl border border-white/10 bg-white p-7 text-civic-heavy shadow-2xl sm:p-9">
      <div className="space-y-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-civic-blue">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-blue">
          CampusFix administrator
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Accept your invitation</h1>
        <p className="text-sm leading-6 text-civic-subtle">
          Set a password to activate your administrator account.
        </p>
      </div>

      {inviteState === 'loading' && (
        <p className="flex items-center gap-2 text-sm text-civic-subtle">
          <Loader2 className="h-4 w-4 animate-spin" />
          Verifying your secure invitation…
        </p>
      )}

      {errorMessage && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {errorMessage}
        </div>
      )}

      {inviteState === 'ready' && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="password" className="text-sm font-medium">Create password</label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="confirm-password" className="text-sm font-medium">Confirm password</label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </div>
          <Button type="submit" className="w-full gap-2" disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            {submitting ? 'Activating account…' : 'Set password and continue'}
          </Button>
        </form>
      )}
    </section>
  );
}
