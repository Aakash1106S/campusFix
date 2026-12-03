'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const fields = [
  ['name', 'Organisation name', 'text', true], ['slug', 'Organisation code', 'text', true],
  ['organisationType', 'Organisation type', 'text', true], ['applicantEmail', 'Official contact email', 'email', true],
  ['administratorEmail', 'First administrator email', 'email', true], ['contactName', 'Contact person', 'text', true],
  ['administratorName', 'First administrator name', 'text', true], ['contactPhone', 'Contact phone', 'tel', false], ['estimatedSize', 'Estimated organisation size', 'text', false],
  ['contactDesignation', 'Contact designation', 'text', false], ['website', 'Official website', 'url', false],
  ['city', 'City', 'text', false], ['region', 'State or region', 'text', false], ['country', 'Country', 'text', false],
] as const;

export function OrganisationApplicationForm() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('');
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = Object.fromEntries([...fields.map(([name]) => [name, String(form.get(name) ?? '')]), ['notes', String(form.get('notes') ?? '')]]);
    try {
      const response = await fetch('/api/organisation-applications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json();
      setMessage(response.ok ? result.message : result.error || 'Unable to submit the application.');
      if (response.ok) formElement.reset();
    } catch { setMessage('Unable to submit the application. Please try again.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-2">
    {fields.map(([name, label, type, required]) => <div key={name}><label htmlFor={name} className="text-sm font-medium text-slate-800">{label}</label><Input id={name} name={name} type={type} required={required} maxLength={name === 'website' ? 500 : 200} />{name === 'slug' && <p className="mt-1 text-xs text-slate-500">Lowercase letters, numbers, and hyphens.</p>}</div>)}
    <div className="sm:col-span-2"><label htmlFor="notes" className="text-sm font-medium text-slate-800">Additional information</label><Textarea id="notes" name="notes" maxLength={1000} rows={3} /></div>
    <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</Button>{message && <p role="status" className="mt-3 text-sm">{message}</p>}</div>
  </form>;
}
