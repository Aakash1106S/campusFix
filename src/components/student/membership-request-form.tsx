'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function MembershipRequestForm() {
  const [slug, setSlug] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const response = await fetch(token ? '/api/student-enrolment/accept' : '/api/organisations/request-membership', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(token ? { token, studentId, department } : { slug: slug.trim().toLowerCase(), studentId, department }) });
      const data = await response.json();
      setMessage(response.ok ? (token ? 'You have joined the organisation. Select it from your dashboard.' : data.message) : data.error || 'Unable to submit your request.');
      if (response.ok && token) setToken('');
    } catch { setMessage('Unable to submit your request. Please try again.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="max-w-xl space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-6">
    <div><label htmlFor="organisation-slug" className="text-sm font-medium">Organisation identifier</label><Input id="organisation-slug" value={slug} onChange={event => setSlug(event.target.value)} required={!token} maxLength={80} /><p className="mt-1 text-xs text-slate-500">Ask your organisation for its public CampusFix identifier.</p></div>
    <div><label htmlFor="membership-student-id" className="text-sm font-medium">Student ID (optional)</label><Input id="membership-student-id" value={studentId} maxLength={80} onChange={event => setStudentId(event.target.value)} /></div>
    <div><label htmlFor="membership-department" className="text-sm font-medium">Department or programme (optional)</label><Input id="membership-department" value={department} maxLength={120} onChange={event => setDepartment(event.target.value)} /></div>
    <div><label htmlFor="enrolment-token" className="text-sm font-medium">Invitation or registration code (optional)</label><Input id="enrolment-token" autoComplete="off" value={token} onChange={event => setToken(event.target.value.trim())} maxLength={64} /><p className="mt-1 text-xs text-slate-500">If you have a code from your organisation, enter it here.</p></div>
    <Button type="submit" disabled={busy}>{busy ? 'Sending…' : token ? 'Join organisation' : 'Request access'}</Button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}
