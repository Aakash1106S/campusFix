import Link from 'next/link';
import { OrganisationApplicationForm } from '@/components/auth/organisation-application-form';

export default function RegisterOrganisationPage() {
  return <main className="min-h-screen bg-[#F8FAFC] px-4 py-12"><div className="mx-auto max-w-3xl space-y-6">
    <Link href="/" className="text-sm font-medium text-blue-700">← CampusFix home</Link>
    <div><h1 className="text-3xl font-semibold text-[#090D1A]">Register your organisation</h1><p className="mt-2 text-sm text-slate-600">Applications are reviewed before an organisation or administrator is activated.</p></div>
    <OrganisationApplicationForm />
  </div></main>;
}
