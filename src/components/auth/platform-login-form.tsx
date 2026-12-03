'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function PlatformLoginForm() {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('');
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/platform/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: form.get('email'), password: form.get('password') }) });
      if (!response.ok) { setMessage('Unable to sign in with these credentials.'); return; }
      router.push('/platform/dashboard'); router.refresh();
    } catch { setMessage('Sign-in is unavailable. Please try again.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={login} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
    <div><label htmlFor="owner-email">Email</label><Input id="owner-email" name="email" type="email" required autoComplete="username" /></div>
    <div><label htmlFor="owner-password">Password</label><Input id="owner-password" name="password" type="password" required autoComplete="current-password" /></div>
    <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>{message && <p role="alert" className="text-sm text-red-700">{message}</p>}
  </form>;
}
