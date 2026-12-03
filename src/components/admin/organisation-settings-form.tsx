'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Settings = { name: string; ticket_prefix: string; ai_enabled: boolean; student_registration_policy: string; contact_email: string | null; contact_phone: string | null; notify_status_updates: boolean; notify_assignment_updates: boolean };
export function OrganisationSettingsForm({ settings, organisationSlug }: { settings: Settings; organisationSlug: string }) {
  const router = useRouter();
  const [name, setName] = useState(settings.name);
  const [prefix, setPrefix] = useState(settings.ticket_prefix);
  const [aiEnabled, setAiEnabled] = useState(settings.ai_enabled);
  const [studentRegistrationPolicy, setStudentRegistrationPolicy] = useState(settings.student_registration_policy);
  const [contactEmail, setContactEmail] = useState(settings.contact_email ?? '');
  const [contactPhone, setContactPhone] = useState(settings.contact_phone ?? '');
  const [notifyStatusUpdates, setNotifyStatusUpdates] = useState(settings.notify_status_updates);
  const [notifyAssignmentUpdates, setNotifyAssignmentUpdates] = useState(settings.notify_assignment_updates);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/organisation-settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, ticketPrefix: prefix, aiEnabled, organisationSlug, studentRegistrationPolicy, contactEmail: contactEmail.trim() || null, contactPhone: contactPhone.trim() || null, notifyStatusUpdates, notifyAssignmentUpdates }) });
      setMessage(response.ok ? 'Settings saved.' : 'Unable to save settings. Check the details and try again.');
      if (response.ok) router.refresh();
    } catch { setMessage('Unable to save settings. Please try again.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={save} className="max-w-xl space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-6">
    <div><label htmlFor="organisation-name" className="text-sm font-medium">Organisation name</label><Input id="organisation-name" value={name} minLength={2} maxLength={200} required onChange={event => setName(event.target.value)} /></div>
    <div><label htmlFor="contact-email" className="text-sm font-medium">Organisation contact email</label><Input id="contact-email" type="email" value={contactEmail} maxLength={254} onChange={event => setContactEmail(event.target.value)} /></div>
    <div><label htmlFor="contact-phone" className="text-sm font-medium">Organisation contact phone</label><Input id="contact-phone" type="tel" value={contactPhone} maxLength={40} onChange={event => setContactPhone(event.target.value)} /></div>
    <div><label htmlFor="ticket-prefix" className="text-sm font-medium">Ticket prefix</label><Input id="ticket-prefix" value={prefix} pattern="[A-Z0-9]{2,12}" required onChange={event => setPrefix(event.target.value.toUpperCase())} /><p className="mt-1 text-xs text-slate-500">2–12 letters or numbers. Existing ticket numbers remain unchanged.</p></div>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={aiEnabled} onChange={event => setAiEnabled(event.target.checked)} /> Allow advisory AI triage for this organisation</label>
    <fieldset className="space-y-2"><legend className="text-sm font-medium">Student in-app issue notifications</legend>
      <label className="flex items-start gap-2 text-sm"><input id="notify-status-updates" type="checkbox" checked={notifyStatusUpdates} onChange={event => setNotifyStatusUpdates(event.target.checked)} /> Notify students about issue status changes</label>
      <label className="flex items-start gap-2 text-sm"><input id="notify-assignment-updates" type="checkbox" checked={notifyAssignmentUpdates} onChange={event => setNotifyAssignmentUpdates(event.target.checked)} /> Notify students about assignments</label>
      <p className="text-xs text-slate-500">Submission confirmations and essential messages are always sent.</p>
    </fieldset>
    <div><label htmlFor="registration-policy" className="text-sm font-medium">Student registration</label><select id="registration-policy" className="mt-1 w-full rounded-lg border border-slate-300 p-2" value={studentRegistrationPolicy} onChange={event => setStudentRegistrationPolicy(event.target.value)}>
      <option value="DISABLED">Disabled</option><option value="INVITATION_ONLY">Restricted</option><option value="APPROVAL_REQUIRED">Administrator approval required</option>
      {studentRegistrationPolicy === 'VERIFIED_DOMAIN' && <option value="VERIFIED_DOMAIN" disabled>Verified domain (not configurable here)</option>}
    </select><p className="mt-1 text-xs text-slate-500">Approval requests require a verified account and never grant access automatically.</p></div>
    <Button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save settings'}</Button>
    {message && <p role="status" className="text-sm">{message}</p>}
  </form>;
}
