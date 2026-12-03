'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export function TenantInvitationAcceptance() {
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get('invitation') ?? '';
    window.history.replaceState(null, '', window.location.pathname);
    setToken(/^[0-9a-f]{64}$/.test(value) ? value : '');
  }, []);
  async function accept() {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/organisation-invitations/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
      const data = await response.json();
      setMessage(response.ok ? 'Invitation accepted. You can now select your organisation in the administrator portal.' : data.error || 'Invitation unavailable.');
      if (response.ok) setToken('');
    } catch { setMessage('Unable to accept the invitation. Please try again.'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
    <p className="text-sm text-slate-600">Sign in with the verified email address that received this invitation. If you need to sign in or create an account, reopen the invitation link afterwards.</p>
    <Button disabled={!token || busy} onClick={accept}>{busy ? 'Accepting…' : 'Accept invitation'}</Button>
    {message && <p role="status" className="text-sm">{message}</p>}
    <div className="flex gap-4 text-sm text-blue-700"><Link href="/student/login">Sign in</Link><Link href="/student/register">Create account</Link><Link href="/admin/dashboard">Administrator portal</Link></div>
  </div>;
}
