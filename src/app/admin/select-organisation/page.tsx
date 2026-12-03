import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { OrganisationSelector } from '@/components/student/organisation-selector';

export default async function SelectAdminOrganisation() {
  if (!(await getAuthenticatedContext())) redirect('/admin/login');
  return <main className="min-h-screen bg-[#F8FAFC] p-6"><div className="mx-auto max-w-3xl space-y-4"><h1 className="text-2xl font-semibold">Select an organisation</h1><OrganisationSelector adminOnly afterSelect="/admin/dashboard" /></div></main>;
}
