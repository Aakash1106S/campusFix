import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { MultiStepReportForm } from '@/components/student/multi-step-report-form';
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
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-wider text-civic-cyan">
          Issue Intake Wizard
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-civic-heavy">
          Report a Campus Infrastructure Problem
        </h1>
        <p className="mt-1 text-sm text-civic-subtle">
          Every report generates a unique tracking ticket and enters the Kalvium facilities triage queue.
        </p>
      </div>

      <MultiStepReportForm
        categories={(categories ?? []) as CategoryRecord[]}
        locations={(locations ?? []) as CampusLocation[]}
      />
    </div>
  );
}
