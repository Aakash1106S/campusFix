import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { TriageQueueClient } from '@/components/admin/triage-queue-client';
import type { CategoryRecord, IssueItem } from '@/types/app.types';

export default async function AdminIssuesPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx || ctx.profile.role !== 'ADMIN') {
    redirect('/dashboard');
  }

  const [{ data: issues }, { data: categories }] = await Promise.all([
    ctx.supabase
      .from('issues')
      .select('*, reporter:profiles!issues_reporter_id_fkey(id, full_name, email, student_id_number)')
      .order('created_at', { ascending: false }),
    ctx.supabase
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-civic-heavy">
          Issue Management &amp; Triage Queue
        </h1>
        <p className="text-sm text-civic-subtle">
          Search, filter, prioritize, assign maintenance units, and export campus issue records.
        </p>
      </div>

      <TriageQueueClient
        issues={(issues ?? []) as IssueItem[]}
        categories={(categories ?? []) as CategoryRecord[]}
      />
    </div>
  );
}
