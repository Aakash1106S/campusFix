'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Organisation = { id: string; name: string; slug: string; status: string; membership_count: number; issue_count: number };
export function PlatformOrganisations({ organisations }: { organisations: Organisation[] }) {
  const router = useRouter();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [emails, setEmails] = useState<Record<string, string>>({});

  async function invite(org: Organisation) {
    const email = (emails[org.id] ?? '').trim();

    if (!email) {
      setMessage('Enter the administrator email address.');
      return;
    }

    if (!window.confirm(
      `Have you independently verified that ${email} is authorised to administer ${org.name}?`
    )) return;

    setBusy(true);
    setMessage('');

    try {
      const response = await fetch(
        `/api/platform/organisations/${org.id}/invite`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, verified: true }),
        }
      );

      const data = await response.json();

      setMessage(
        response.ok
          ? data.delivery === 'sent'
            ? 'Administrator invitation sent.'
            : 'Invitation created, but email delivery failed. Reissue to retry.'
          : data.error || 'Unable to create invitation.'
      );

      if (response.ok) router.refresh();
    } catch {
      setMessage('Unable to create invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function change(org: Organisation) {
    const status = org.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    if (!window.confirm(`${org.status === 'PENDING' ? 'Activate after independently verifying' : status === 'ACTIVE' ? 'Restore' : 'Suspend'} ${org.name}?`)) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/platform/organisations/${org.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, reason: reasons[org.id] ?? '' }) });
      const data = await response.json();
      setMessage(response.ok ? 'Organisation status updated.' : data.error || 'Unable to update organisation.');
      if (response.ok) router.refresh();
    } catch { setMessage('Unable to update organisation.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4"><h2 className="text-xl font-semibold">Organisations</h2>{message && <p role="status" className="text-sm">{message}</p>}
    {organisations.map(org => <article key={org.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{org.name} <span className="text-xs text-slate-500">({org.slug})</span></p><span className="text-xs font-semibold">{org.status}</span></div><p className="text-sm text-slate-600">{org.membership_count} memberships · {org.issue_count} reports</p>
      {['ACTIVE', 'SUSPENDED', 'PENDING'].includes(org.status) && <div className="flex flex-wrap gap-2"><Input aria-label={`Reason for ${org.name}`} placeholder="Reason for status change" value={reasons[org.id] ?? ''} onChange={event => setReasons(old => ({ ...old, [org.id]: event.target.value }))} className="max-w-xs" /><Button variant="outline" disabled={busy} onClick={() => change(org)}>{org.status === 'ACTIVE' ? 'Suspend' : org.status === 'PENDING' ? 'Activate' : 'Restore'}</Button></div>}

      {org.status === 'PENDING' && (
        <div className="space-y-3 rounded-lg border border-slate-200 p-4">
          <p className="text-sm font-semibold">
            First administrator
          </p>
          <p className="text-xs text-slate-500">
            Invite an independently verified administrator before activating
            this organisation. Reissuing replaces the previous pending invitation.
          </p>
          <div className="flex flex-wrap gap-2">
            <Input
              type="email"
              aria-label={`Administrator email for ${org.name}`}
              placeholder="Administrator email"
              value={emails[org.id] ?? ''}
              onChange={event => setEmails(old => ({
                ...old,
                [org.id]: event.target.value,
              }))}
              className="max-w-sm"
            />
            <Button
              disabled={busy || !(emails[org.id] ?? '').trim()}
              onClick={() => invite(org)}
            >
              Invite First Administrator
            </Button>
          </div>
        </div>
      )}
    </article>)}
  </section>;
}
