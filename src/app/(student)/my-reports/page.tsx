import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PlusCircle } from 'lucide-react';
import { getAuthenticatedContext, getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { OrganisationSelector } from '@/components/student/organisation-selector';
import { Button } from '@/components/ui/button';
import { MyReportsClient } from '@/components/student/my-reports-client';
import { PageHeader } from '@/components/shared/page-header';
import type { CategoryRecord, IssueItem } from '@/types/app.types';

export default async function MyReportsPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/student/login');
  }
  const tenant = await getTenantAuthenticatedContext();
  if (!tenant) return <OrganisationSelector />;

  const [{ data: issues }, { data: categories }] = await Promise.all([
    ctx.supabase
      .from('issues')
      .select('*')
      .eq('reporter_id', ctx.userId)
      .eq('organisation_id', tenant.organisation.organisationId)
      .order('created_at', { ascending: false }),
    ctx.supabase
      .from('categories')
      .select('*')
      .eq('organisation_id', tenant.organisation.organisationId)
      .order('sort_order', { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <OrganisationSelector currentName={tenant.organisation.name} />
      <PageHeader
        eyebrow="Your activity"
        title="My Reports"
        description="View and search all infrastructure complaints you have filed."
        actions={
          <Link href="/report">
          <Button className="gap-2">
            <PlusCircle className="h-4 w-4" />
            New Complaint
          </Button>
          </Link>
        }
      />

      <MyReportsClient
        issues={(issues ?? []) as IssueItem[]}
        categories={(categories ?? []) as CategoryRecord[]}
      />
    </div>
  );
}
