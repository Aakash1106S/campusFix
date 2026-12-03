import React from 'react';
import { redirect } from 'next/navigation';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import {
  DuplicatesConsole,
  type DuplicateGroupRecord,
} from '@/components/admin/duplicates-console';
import { PageHeader } from '@/components/shared/page-header';

export default async function AdminDuplicatesPage() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx || ctx.organisation.role !== 'ORG_ADMIN') {
    redirect('/admin/select-organisation');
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
    .eq('organisation_id', ctx.organisation.organisationId)
    .order('created_at', { ascending: false });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Advisory review"
        title="AI Duplicate Review Console"
        description="Advisory incident clusters flagged by Gemini. Confirm or dismiss manually — zero tickets are automatically deleted or merged."
      />
      <DuplicatesConsole initialGroups={(groups ?? []) as unknown as DuplicateGroupRecord[]} />
    </div>
  );
}
