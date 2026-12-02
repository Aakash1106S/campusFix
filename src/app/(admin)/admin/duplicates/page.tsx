import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import {
  DuplicatesConsole,
  type DuplicateGroupRecord,
} from '@/components/admin/duplicates-console';

export default async function AdminDuplicatesPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx || ctx.profile.role !== 'ADMIN') {
    redirect('/dashboard');
  }

  const { data: groups } = await ctx.supabase
    .from('issue_groups')
    .select(
      `
      *,
      primary_issue:issues!issue_groups_primary_issue_id_fkey(id, ticket_number, title, description, category, status, building, floor, room_or_area, created_at),
      members:issue_group_members(
        id,
        issue:issues(id, ticket_number, title, description, category, status, building, floor, room_or_area, created_at)
      )
    `
    )
    .order('created_at', { ascending: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-civic-heavy">
          AI Duplicate Review Console
        </h1>
        <p className="text-sm text-civic-subtle">
          Advisory incident clusters flagged by Gemini. Confirm or dismiss manually — zero tickets are automatically deleted or merged.
        </p>
      </div>
      <DuplicatesConsole initialGroups={(groups ?? []) as unknown as DuplicateGroupRecord[]} />
    </div>
  );
}
