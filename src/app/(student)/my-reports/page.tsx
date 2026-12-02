import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PlusCircle } from 'lucide-react';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { Button } from '@/components/ui/button';
import { MyReportsClient } from '@/components/student/my-reports-client';
import type { CategoryRecord, IssueItem } from '@/types/app.types';

export default async function MyReportsPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login');
  }

  const [{ data: issues }, { data: categories }] = await Promise.all([
    ctx.supabase
      .from('issues')
      .select('*')
      .eq('reporter_id', ctx.userId)
      .order('created_at', { ascending: false }),
    ctx.supabase
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-civic-heavy">My Reports</h1>
          <p className="text-sm text-civic-subtle">
            View and search all infrastructure complaints you have filed.
          </p>
        </div>
        <Link href="/report">
          <Button className="gap-2">
            <PlusCircle className="h-4 w-4" />
            New Complaint
          </Button>
        </Link>
      </div>

      <MyReportsClient
        issues={(issues ?? []) as IssueItem[]}
        categories={(categories ?? []) as CategoryRecord[]}
      />
    </div>
  );
}
