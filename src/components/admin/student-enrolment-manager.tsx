'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Entry = { id: string; email: string | null; uses: number; max_uses: number; expires_at: string; revoked_at: string | null };
export function StudentEnrolmentManager({ organisationSlug }: { organisationSlug: string }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [email, setEmail] = useState('');
  const [maxUses, setMaxUses] = useState(1);
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    const response = await fetch(`/api/student-enrolment?organisation=${encodeURIComponent(organisationSlug)}`, { cache: 'no-store' });
    if (!response.ok) { setMessage('Unable to load enrolment codes.'); return; }
    const body: { tokens: Entry[] } = await response.json(); setEntries(body.tokens);
  }, [organisationSlug]);
  useEffect(() => { void load().catch(() => setMessage('Unable to load enrolment codes.')); }, [load]);
  async function create(event: React.FormEvent) {
    event.preventDefault(); setMessage(''); setToken('');
    try {
      const response = await fetch('/api/student-enrolment', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organisationSlug, email: email.trim() || null, maxUses: email.trim() ? 1 : maxUses }) });
      if (!response.ok) { setMessage('Unable to create an enrolment code.'); return; }
      const body: { token: string } = await response.json(); setToken(body.token); await load();
    } catch { setMessage('Unable to create an enrolment code.'); }
  }
  async function revoke(id: string) {
    try {
      const response = await fetch('/api/student-enrolment', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organisationSlug, id }) });
      if (!response.ok) { setMessage('Unable to revoke this code.'); return; }
      await load();
    } catch { setMessage('Unable to revoke this code.'); }
  }
  return <section className="max-w-xl space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6">
    <h2 className="text-lg font-semibold">Student invitations and registration codes</h2>
    <p className="text-sm text-slate-600">Codes expire after seven days. Enter an email to restrict an invitation to that verified account, or leave it blank to create a shared registration code. Share codes privately.</p>
    <form onSubmit={create} className="space-y-3">
      <label className="block text-sm">Invited email (optional)<Input type="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} /></label>
      {!email.trim() && <label className="block text-sm">Maximum uses<Input type="number" min={1} max={100} value={maxUses} onChange={event => setMaxUses(Number(event.target.value))} required /></label>}
      <Button type="submit">Create code</Button>
    </form>
    {token && <div className="break-all rounded-lg bg-slate-100 p-3 text-sm"><p>Copy and share this code securely. It will not be shown again.</p><code>{token}</code></div>}
    {message && <p role="status" className="text-sm">{message}</p>}
    <ul className="space-y-2 text-sm">{entries.map(entry => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2"><span>{entry.email || 'Shared code'} · {entry.uses}/{entry.max_uses} uses · expires {new Date(entry.expires_at).toLocaleDateString()}{entry.revoked_at ? ' · revoked' : ''}</span>{!entry.revoked_at && <Button type="button" variant="outline" onClick={() => void revoke(entry.id)}>Revoke</Button>}</li>)}</ul>
  </section>;
}
