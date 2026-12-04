'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Organisation = { slug: string; organisation_name: string; organisation_status: string; membership_status: string; membership_role: string };

export function OrganisationSelector({ currentName, adminOnly = false, afterSelect }: { currentName?: string; adminOnly?: boolean; afterSelect?: '/admin/dashboard' }) {
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/organisations', { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        setOrganisations(data.organisations.filter((item: Organisation) => item.organisation_status === 'ACTIVE' && item.membership_status === 'ACTIVE' && (item.membership_role === (adminOnly ? 'ORG_ADMIN' : 'STUDENT'))));
      })
      .catch(() => setError('Unable to load your organisations.'));
  }, [adminOnly]);

  async function selectOrganisation(slug: string) {
    if (!slug) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/organisations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug }),
      });
      if (!response.ok) throw new Error();
      // A full navigation drops cached tenant-specific client state and forms.
      if (afterSelect) window.location.assign(afterSelect);
      else window.location.reload();
    } catch {
      setError('Organisation unavailable. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="mx-auto w-full max-w-3xl rounded-xl border border-[#E2E8F0] bg-white p-4">
    <label htmlFor="organisation" className="block text-sm font-medium text-[#090D1A]">
      {currentName ? `Organisation: ${currentName}` : adminOnly ? 'Select an organisation to administer' : 'Select an organisation to continue'}
    </label>
    <select id="organisation" defaultValue="" disabled={busy} onChange={event => selectOrganisation(event.target.value)} className="mt-2 w-full rounded-lg border border-[#E2E8F0] p-2">
      <option value="">Choose an organisation</option>
      {organisations.map(org => <option key={org.slug} value={org.slug}>{org.organisation_name}</option>)}
    </select>
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    {!adminOnly && <Link href="/join" className="mt-3 inline-block text-sm text-blue-700 underline">Request access to an organisation</Link>}
  </div>;
}
