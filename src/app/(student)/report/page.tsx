import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { MultiStepReportForm } from '@/components/student/multi-step-report-form';
import { PageHeader } from '@/components/shared/page-header';
import type { CampusLocation, CategoryRecord } from '@/types/app.types';

export default async function ReportIssuePage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login');
  }

  const [{ data: categories }, { data: locations }] = await Promise.all([
    ctx.supabase
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    ctx.supabase
      .from('campus_locations')
      .select('*')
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

      <MultiStepReportForm
        categories={(categories ?? []) as CategoryRecord[]}
        locations={(locations ?? []) as CampusLocation[]}
      />
    </div>
  );
}
