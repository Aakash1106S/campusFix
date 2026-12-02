import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { LocationsManager } from '@/components/admin/locations-manager';
import type { CampusLocation } from '@/types/app.types';

export default async function AdminLocationsPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx || ctx.profile.role !== 'ADMIN') {
    redirect('/dashboard');
  }

  const { data: locations } = await ctx.supabase
    .from('campus_locations')
    .select('*')
    .order('zone', { ascending: true })
    .order('building', { ascending: true })
    .order('floor', { ascending: true });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-civic-heavy">
          Campus Location Directory
        </h1>
        <p className="text-sm text-civic-subtle">
          Manage Kalvium campus zones, buildings, floors, and rooms available during complaint submission.
        </p>
      </div>
      <LocationsManager initialLocations={(locations ?? []) as CampusLocation[]} />
    </div>
  );
}
