import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, MapPin, Clock } from 'lucide-react';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { formatDateTime } from '@/lib/utils';
import { TicketNumber } from '@/components/shared/ticket-number';
import { StatusBadge } from '@/components/shared/status-badge';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { LifecycleStepper } from '@/components/shared/lifecycle-stepper';
import { AdminIssueManager } from '@/components/admin/admin-issue-manager';
import type {
  CategoryRecord,
  IssueAssignment,
  IssueItem,
  IssuePriority,
  IssueStatus,
  IssueUpdate,
} from '@/types/app.types';

export default async function AdminIssueDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx || ctx.organisation.role !== 'ORG_ADMIN') {
    redirect('/admin/select-organisation');
  }

  const { id } = await params;

  const [{ data: issue }, { data: updates }, { data: assignments }, { data: categories }] =
    await Promise.all([
      ctx.supabase
        .from('issues')
        .select(
          '*, reporter:profiles!issues_reporter_id_fkey(id, full_name, email, phone_number)'
        )
        .eq('id', id)
        .eq('organisation_id', ctx.organisation.organisationId)
        .single(),
      ctx.supabase
        .from('issue_updates')
        .select('*, author:profiles!issue_updates_author_id_fkey(id, full_name, role)')
        .eq('issue_id', id)
        .eq('organisation_id', ctx.organisation.organisationId)
        .order('created_at', { ascending: true }),
      ctx.supabase
        .from('assignments')
        .select('*')
        .eq('issue_id', id)
        .eq('organisation_id', ctx.organisation.organisationId)
        .order('assigned_at', { ascending: false }),
      ctx.supabase.from('categories').select('*').eq('organisation_id', ctx.organisation.organisationId).order('sort_order', { ascending: true }),
    ]);

  if (!issue) {
    notFound();
  }

  const { data: memberDetails } = await ctx.supabase.rpc('get_organisation_member_details', {
    p_organisation_id: ctx.organisation.organisationId,
    p_user_id: issue.reporter_id,
  });
  const tenantIssue = {
    ...issue,
    reporter: issue.reporter ? { ...issue.reporter, student_id_number: memberDetails?.[0]?.student_id_number ?? null } : null,
  };

  const resolvePhotos = async (paths: string[]) => {
    const items = await Promise.all(
      (paths ?? []).map(async (p) => {
        const { data } = await ctx.supabase.storage
          .from('issue-attachments')
          .createSignedUrl(p, 300);
        return data?.signedUrl ? { path: p, url: data.signedUrl } : null;
      })
    );
    return items.filter((x): x is { path: string; url: string } => x !== null);
  };

  const [signedPhotos, signedResolutionPhotos] = await Promise.all([
    resolvePhotos(issue.photo_urls ?? []),
    resolvePhotos(issue.resolution_photo_urls ?? []),
  ]);

  return (
    <div className="space-y-6">
      <Link
        href="/admin/issues"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-civic-subtle hover:text-civic-heavy"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Triage Queue
      </Link>

      <div className="rounded-2xl border border-civic-border bg-white p-6 space-y-5 shadow-sm">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <TicketNumber value={issue.ticket_number} size="md" />
            <StatusBadge status={issue.status as IssueStatus} />
            <PriorityBadge priority={issue.priority as IssuePriority} />
            <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-civic-subtle">
              {issue.category}
            </span>
          </div>
          <h1 className="text-3xl font-medium tracking-[-0.05em] text-civic-heavy sm:text-4xl">{issue.title}</h1>
          <div className="flex flex-wrap items-center gap-4 text-xs text-civic-subtle">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-civic-cyan" />
              {issue.building} • {issue.floor} • {issue.room_or_area}
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              Submitted {formatDateTime(issue.created_at)}
            </span>
          </div>
        </div>

        <LifecycleStepper status={issue.status as IssueStatus} />
      </div>

      <AdminIssueManager
        issue={tenantIssue as IssueItem}
        categories={(categories ?? []) as CategoryRecord[]}
        updates={(updates ?? []) as IssueUpdate[]}
        assignments={(assignments ?? []) as IssueAssignment[]}
        signedPhotos={signedPhotos}
        signedResolutionPhotos={signedResolutionPhotos}
      />
    </div>
  );
}
