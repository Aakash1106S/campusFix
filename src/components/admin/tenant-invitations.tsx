'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Invitation = { id: string; email: string; status: string; expires_at: string };
export function TenantInvitations({ organisationId, organisationSlug, initialInvitations }: { organisationId: string; organisationSlug: string; initialInvitations: Invitation[] }) {
  const [items, setItems] = useState(initialInvitations);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function reload() {
    const response = await fetch(`/api/organisation-invitations?organisation=${encodeURIComponent(organisationSlug)}`, { cache: 'no-store' });
    if (!response.ok) { setItems([]); return; }
    const data = await response.json(); setItems(data.invitations);
  }
  async function create(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/organisation-invitations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, organisationSlug }) });
      const data = await response.json();
      setMessage(response.ok ? data.delivery === 'sent' ? 'Invitation sent.' : 'Invitation created, but email delivery is pending. Resend when delivery is configured.' : data.error || 'Unable to create invitation.');
      if (response.ok) { setEmail(''); await reload(); }
    } catch { setMessage('Unable to create invitation.'); }
    finally { setBusy(false); }
  }
  async function action(item: Invitation, resend: boolean) {
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/organisation-invitations/${item.id}${resend ? '/resend' : ''}`, resend
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organisationId }) }
        : { method: 'DELETE' });
      const data = await response.json();
      setMessage(response.ok ? resend && data.delivery === 'pending' ? 'Email delivery is still pending.' : resend ? 'Invitation resent.' : 'Invitation revoked.' : data.error || 'Invitation unavailable.');
      await reload();
    } catch { setMessage('Unable to update invitation.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"><div><h2 className="font-semibold text-[#090D1A]">Administrator invitations</h2><p className="text-sm text-slate-600">Only the invited verified email can accept access. Invitations expire after 24 hours.</p></div>
    <form onSubmit={create} className="flex flex-wrap gap-2"><label htmlFor="invite-email" className="sr-only">Administrator email</label><Input id="invite-email" type="email" required value={email} onChange={event => setEmail(event.target.value)} className="max-w-sm" /><Button type="submit" disabled={busy}>Send invitation</Button></form>
    {message && <p role="status" className="text-sm">{message}</p>}
    {items.length === 0 ? <p className="text-sm text-slate-500">No invitations yet.</p> : <ul className="divide-y divide-slate-100">{items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span>{item.email} · {item.status}</span>{['PENDING', 'EXPIRED'].includes(item.status) && <span className="flex gap-2"><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => action(item, true)}>Resend</Button>{item.status === 'PENDING' && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => action(item, false)}>Revoke</Button>}</span>}</li>)}</ul>}
  </section>;
}
