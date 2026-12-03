import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext, getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { ProfileForm } from '@/components/student/profile-form';
import { OrganisationSelector } from '@/components/student/organisation-selector';
import type { UserProfile } from '@/types/app.types';
import { PageHeader } from '@/components/shared/page-header';

export default async function StudentProfilePage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/student/login');
  }
  const tenant = await getTenantAuthenticatedContext();
  if (!tenant) return <OrganisationSelector />;
  const { data } = await tenant.supabase.rpc('get_own_organisation_profile', { p_organisation_id: tenant.organisation.organisationId });
  if (!data?.[0]) return <p>Profile is unavailable.</p>;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="My Profile"
        description="Keep your student contact information up to date for maintenance coordination."
      />
      <OrganisationSelector currentName={tenant.organisation.name} />
      <ProfileForm key={tenant.organisation.organisationId} profile={data[0] as UserProfile} organisationSlug={tenant.organisation.slug} />
    </div>
  );
}
