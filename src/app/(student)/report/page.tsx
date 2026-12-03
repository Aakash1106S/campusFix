import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext, getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { MultiStepReportForm } from '@/components/student/multi-step-report-form';
import { OrganisationSelector } from '@/components/student/organisation-selector';
import { PageHeader } from '@/components/shared/page-header';
import type { CampusLocation, CategoryRecord } from '@/types/app.types';

export default async function ReportIssuePage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/student/login');
  }

  const tenant = await getTenantAuthenticatedContext();
  if (!tenant) return <OrganisationSelector />;

  const [{ data: categories }, { data: locations }] = await Promise.all([
    ctx.supabase
      .from('categories')
      .select('*')
      .eq('organisation_id', tenant.organisation.organisationId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    ctx.supabase
      .from('campus_locations')
      .select('*')
      .eq('organisation_id', tenant.organisation.organisationId)
      .eq('is_active', true)
      .order('zone', { ascending: true })
      .order('building', { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="New report · Step-by-step"
        title="Report a campus issue"
        description="Add the details that will help the campus team understand, locate and address the issue."
        className="mx-auto w-full max-w-3xl"
      />

      <OrganisationSelector currentName={tenant.organisation.name} />

      <MultiStepReportForm
        key={tenant.organisation.organisationId}
        organisationSlug={tenant.organisation.slug}
        categories={(categories ?? []) as CategoryRecord[]}
        locations={(locations ?? []) as CampusLocation[]}
      />
    </div>
  );
}
