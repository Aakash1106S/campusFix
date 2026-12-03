'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Json } from '@/types/database.types';

type Application = { id: string; organisation_details: Json; applicant_email: string; proposed_admin_email: string; status: string; organisation_id: string | null; first_invitation_id: string | null; first_invitation_status: string | null };
export function PlatformApplicationList({ applications }: { applications: Application[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState('');
  const [reason, setReason] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  async function decide(id: string, decision: 'APPROVE' | 'REJECT') {
    if (!window.confirm(decision === 'APPROVE' ? 'Confirm that you independently verified this organisation and proposed administrator before approving.' : 'Reject this organisation application?')) return;
    setBusy(id); setMessage('');
    try {
      const response = await fetch(`/api/platform/applications/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, reason: reason[id] || undefined, verified: decision === 'APPROVE' }) });
      const data = await response.json();
      setMessage(response.ok ? data.delivery === 'pending' ? 'Approved. Invitation delivery is pending; retry after email is configured.' : `Application ${decision === 'APPROVE' ? 'approved' : 'rejected'}.` : data.error || 'Unable to review application.');
      if (response.ok) router.refresh();
    } catch { setMessage('Unable to review application.'); }
    finally { setBusy(''); }
  }
  async function resend(application: Application) {
    if (!application.first_invitation_id || !application.organisation_id) return;
    setBusy(application.id); setMessage('');
    try {
      const response = await fetch(`/api/organisation-invitations/${application.first_invitation_id}/resend`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ organisationId: application.organisation_id }) });
      const data = await response.json();
      setMessage(response.ok ? data.delivery === 'sent' ? 'Invitation sent.' : 'Email delivery is still pending.' : data.error || 'Invitation unavailable.');
      if (response.ok) router.refresh();
    } catch { setMessage('Unable to resend invitation.'); }
    finally { setBusy(''); }
  }
  return <div className="space-y-4">{message && <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm">{message}</p>}{applications.length === 0 && <p className="text-sm text-slate-500">No applications yet.</p>}
    {applications.map(application => {
      const details = application.organisation_details && typeof application.organisation_details === 'object' && !Array.isArray(application.organisation_details) ? application.organisation_details : {};
      return <article key={application.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-[#090D1A]">{String(details.name ?? 'Organisation')}</h2><span className="text-xs font-semibold">{application.status}</span></div><p className="text-sm text-slate-600">Code: {String(details.slug ?? '')} · Contact: {application.applicant_email} · Proposed administrator: {application.proposed_admin_email}</p>
        <p className="text-sm text-slate-600">{String(details.city ?? '')} {String(details.region ?? '')} {String(details.country ?? '')} · {String(details.website ?? '')}</p>
        <p className="text-sm text-slate-600">Contact: {String(details.contact_name ?? '')} · {String(details.contact_designation ?? '')} · Type: {String(details.organisation_type ?? '')}</p>
        <p className="text-sm text-slate-600">Proposed administrator: {String(details.administrator_name ?? '')} · Contact phone: {String(details.contact_phone ?? '')} · Estimated size: {String(details.estimated_size ?? '')}</p>
        {Boolean(details.notes) && <p className="whitespace-pre-wrap text-sm text-slate-600">{String(details.notes)}</p>}
        {application.status === 'PENDING' && <div className="flex flex-wrap gap-2"><Button disabled={Boolean(busy)} onClick={() => decide(application.id, 'APPROVE')}>Approve</Button><Input aria-label="Rejection reason" placeholder="Rejection reason" value={reason[application.id] ?? ''} onChange={event => setReason(old => ({ ...old, [application.id]: event.target.value }))} className="max-w-xs" /><Button variant="outline" disabled={Boolean(busy)} onClick={() => decide(application.id, 'REJECT')}>Reject</Button></div>}
        {application.status === 'APPROVED' && ['PENDING', 'EXPIRED'].includes(application.first_invitation_status ?? '') && <Button variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => resend(application)}>Resend first administrator invitation</Button>}
      </article>;
    })}
  </div>;
}
