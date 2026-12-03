import { redirect } from 'next/navigation';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { OrganisationSettingsForm } from '@/components/admin/organisation-settings-form';
import { PageHeader } from '@/components/shared/page-header';
import { StudentEnrolmentManager } from '@/components/admin/student-enrolment-manager';

export default async function OrganisationSettingsPage() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx || ctx.organisation.role !== 'ORG_ADMIN') redirect('/admin/select-organisation');
  const { data } = await ctx.supabase.rpc('get_organisation_admin_settings_v3', { p_organisation_id: ctx.organisation.organisationId });
  return <div className="space-y-6"><PageHeader eyebrow="Organisation" title="Organisation settings" description="Manage contact details, reporting, notifications and advisory AI for this organisation." />
    {data?.[0] ? <OrganisationSettingsForm key={ctx.organisation.organisationId} settings={data[0]} organisationSlug={ctx.organisation.slug} /> : <p>Settings are unavailable. Please try again.</p>}
    <StudentEnrolmentManager key={`enrolment-${ctx.organisation.organisationId}`} organisationSlug={ctx.organisation.slug} />
  </div>;
}
