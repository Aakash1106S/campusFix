'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, MailPlus, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDateTime } from '@/lib/utils';
import type { AdminInvitation } from '@/types/app.types';

export function AdministratorInviteForm() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [invitations, setInvitations] = useState<AdminInvitation[]>([]);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null);

  const loadInvitations = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/provision');
      const result = (await response.json()) as {
        invitations?: AdminInvitation[];
        error?: string;
      };
      if (!response.ok || !result.invitations) {
        setListError(result.error || 'Could not load invitation statuses.');
        return;
      }
      setInvitations(result.invitations);
      setListError(null);
    } catch (error) {
      console.error('Administrator invitation list request failed:', error);
      setListError('A network error interrupted loading invitations.');
    }
  }, []);

  useEffect(() => {
    void loadInvitations();
  }, [loadInvitations]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/admin/provision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email }),
      });
      const result = (await response.json()) as { error?: string; invited?: string };

      if (!response.ok) {
        setMessage({ type: 'error', text: result.error || 'Could not send the invitation.' });
        return;
      }

      setMessage({
        type: 'success',
        text: `Administrator invitation sent to ${result.invited}. It expires in 24 hours.`,
      });
      setFullName('');
      setEmail('');
      await loadInvitations();
    } catch (error) {
      console.error('Administrator invitation request failed:', error);
      setMessage({ type: 'error', text: 'A network error interrupted the invitation. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function revokeInvitation(invitationId: string) {
    setBusyInvitationId(invitationId);
    setListError(null);
    try {
      const response = await fetch(`/api/admin/provision/${invitationId}`, { method: 'DELETE' });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setListError(result.error || 'Could not revoke the invitation.');
        return;
      }
      await loadInvitations();
    } catch (error) {
      console.error('Administrator invitation revocation failed:', error);
      setListError('A network error interrupted revoking the invitation.');
    } finally {
      setBusyInvitationId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="max-w-3xl rounded-2xl border border-civic-border bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-start gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5 text-civic-blue">
            <MailPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-civic-heavy">Invite an administrator</h2>
            <p className="mt-1 text-sm leading-6 text-civic-subtle">
              Invitations are single-use and expire after 24 hours. The recipient verifies their
              email and chooses their own password before administrator access is activated.
            </p>
          </div>
        </div>

        {message && (
          <div
            role={message.type === 'error' ? 'alert' : 'status'}
            className={`mb-5 flex items-start gap-2 rounded-lg border p-3 text-sm ${
              message.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            {message.type === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            {message.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-[1fr_1.2fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <label htmlFor="fullName" className="text-sm font-medium text-civic-heavy">Full name</label>
            <Input
              id="fullName"
              autoComplete="name"
              required
              minLength={2}
              maxLength={100}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Administrator name"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-medium text-civic-heavy">Email address</label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@campus.edu"
            />
          </div>
          <Button type="submit" className="gap-2" disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailPlus className="h-4 w-4" />}
            {submitting ? 'Sending…' : 'Invite'}
          </Button>
        </form>

        <p className="mt-5 border-t border-civic-border pt-4 text-xs leading-5 text-civic-subtle">
          Public administrator sign-up is disabled. Only active administrators can issue invites;
          invited profiles receive the ADMIN role only after the server verifies acceptance.
        </p>
      </section>

      <section className="overflow-hidden rounded-2xl border border-civic-border bg-white">
        <div className="border-b border-civic-border px-5 py-4 sm:px-6">
          <h2 className="font-semibold text-civic-heavy">Administrator invitations</h2>
          <p className="mt-1 text-xs text-civic-subtle">
            Pending, accepted, expired and revoked invitations.
          </p>
        </div>

        {listError && (
          <p role="alert" className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {listError}
          </p>
        )}

        {invitations.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-civic-subtle sm:px-6">
            No administrator invitations yet.
          </p>
        ) : (
          <ul className="divide-y divide-civic-border">
            {invitations.map((invitation) => (
              <li key={invitation.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-civic-heavy">{invitation.email}</p>
                  <p className="mt-1 text-xs text-civic-subtle">
                    Invited {formatDateTime(invitation.created_at)}
                    {invitation.status === 'PENDING' && ` · Expires ${formatDateTime(invitation.expires_at)}`}
                    {invitation.accepted_at && ` · Accepted ${formatDateTime(invitation.accepted_at)}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      invitation.status === 'ACCEPTED'
                        ? 'bg-emerald-50 text-emerald-700'
                        : invitation.status === 'PENDING'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {invitation.status}
                  </span>
                  {invitation.status === 'PENDING' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyInvitationId === invitation.id}
                      onClick={() => void revokeInvitation(invitation.id)}
                      className="gap-1.5"
                    >
                      {busyInvitationId === invitation.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-rose-600" />
                      )}
                      Revoke
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
