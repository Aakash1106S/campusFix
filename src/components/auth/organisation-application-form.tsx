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

const fieldMaxLengths: Record<(typeof fields)[number][0], number> = {
  name: 200,
  slug: 80,
  organisationType: 80,
  applicantEmail: 254,
  administratorEmail: 254,
  contactName: 120,
  administratorName: 120,
  contactPhone: 40,
  estimatedSize: 40,
  contactDesignation: 120,
  website: 500,
  city: 120,
  region: 120,
  country: 120,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readFieldErrors(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, errors]) =>
      Array.isArray(errors) && typeof errors[0] === 'string' ? [[name, errors[0]]] : [],
    ),
  );
}

export function OrganisationApplicationForm() {
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('');
    setFieldErrors({});
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = Object.fromEntries([...fields.map(([name]) => [name, String(form.get(name) ?? '')]), ['notes', String(form.get('notes') ?? '')]]);
    try {
      const response = await fetch('/api/organisation-applications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const payload: unknown = await response.json();
      const result = isRecord(payload) ? payload : {};
      if (!response.ok) setFieldErrors(readFieldErrors(result.fieldErrors));
      const responseMessage = response.ok ? result.message : result.error;
      setMessage(typeof responseMessage === 'string' ? responseMessage : 'Unable to submit the application.');
      if (response.ok) formElement.reset();
    } catch { setMessage('Unable to submit the application. Please try again.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-2">
    {fields.map(([name, label, type, required]) => <div key={name}><label htmlFor={name} className="text-sm font-medium text-slate-800">{label}</label><Input id={name} name={name} type={type} required={required} maxLength={fieldMaxLengths[name]} aria-invalid={Boolean(fieldErrors[name])} aria-describedby={fieldErrors[name] ? `${name}-error` : undefined} onChange={() => setFieldErrors(current => { const next = { ...current }; delete next[name]; return next; })} />{fieldErrors[name] && <p id={`${name}-error`} role="alert" className="mt-1 text-xs text-red-700">{fieldErrors[name]}</p>}{name === 'slug' && <p className="mt-1 text-xs text-slate-500">Lowercase letters, numbers, and hyphens.</p>}</div>)}
    <div className="sm:col-span-2"><label htmlFor="notes" className="text-sm font-medium text-slate-800">Additional information</label><Textarea id="notes" name="notes" maxLength={1000} rows={3} aria-invalid={Boolean(fieldErrors.notes)} aria-describedby={fieldErrors.notes ? 'notes-error' : undefined} onChange={() => setFieldErrors(current => { const next = { ...current }; delete next.notes; return next; })} />{fieldErrors.notes && <p id="notes-error" role="alert" className="mt-1 text-xs text-red-700">{fieldErrors.notes}</p>}</div>
    <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</Button>{message && <p role="status" className="mt-3 text-sm">{message}</p>}</div>
  </form>;
}
