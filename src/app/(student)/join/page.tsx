import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { MembershipRequestForm } from '@/components/student/membership-request-form';
import { PageHeader } from '@/components/shared/page-header';

export default async function JoinOrganisationPage() {
  if (!(await getAuthenticatedContext())) redirect('/student/login');
  return <div className="mx-auto max-w-3xl space-y-6"><PageHeader eyebrow="Organisation access" title="Request access to an organisation" description="If the organisation permits requests, an administrator can review your membership." /><MembershipRequestForm /></div>;
}
