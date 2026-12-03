import React from 'react';
import { redirect } from 'next/navigation';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { LocationsManager } from '@/components/admin/locations-manager';
import type { CampusLocation } from '@/types/app.types';
import { PageHeader } from '@/components/shared/page-header';

export default async function AdminLocationsPage() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx || ctx.organisation.role !== 'ORG_ADMIN') {
    redirect('/admin/select-organisation');
  }

  const { data: locations } = await ctx.supabase
    .from('campus_locations')
    .select('*')
    .eq('organisation_id', ctx.organisation.organisationId)
    .order('zone', { ascending: true })
    .order('building', { ascending: true })
    .order('floor', { ascending: true });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Campus directory"
        title="Campus Location Directory"
        description="Manage campus zones, buildings, floors, and rooms available during complaint submission."
      />
      <LocationsManager initialLocations={(locations ?? []) as CampusLocation[]} organisationSlug={ctx.organisation.slug} />
    </div>
  );
}
