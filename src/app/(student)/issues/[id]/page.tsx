import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, MapPin, Wrench, Clock, CheckCircle2 } from 'lucide-react';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { isReopenEligible } from '@/lib/workflow';
import { formatDateTime } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { TicketNumber } from '@/components/shared/ticket-number';
import { StatusBadge } from '@/components/shared/status-badge';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { LifecycleStepper } from '@/components/shared/lifecycle-stepper';
import { SignedPhotoGallery } from '@/components/shared/signed-photo-gallery';
import { ReopenIssueModal } from '@/components/student/reopen-issue-modal';
import type { IssuePriority, IssueStatus } from '@/types/app.types';

export default async function StudentIssueDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    redirect('/student/login');
  }

  const { id } = await params;

  const { data: issue, error } = await ctx.supabase
    .from('issues')
    .select('*')
    .eq('id', id)
    .eq('organisation_id', ctx.organisation.organisationId)
    .eq('reporter_id', ctx.userId)
    .single();

  if (error || !issue) {
    notFound();
  }

  // Explicitly load only public updates for student view (RLS also enforces is_internal = false)
  const { data: updates } = await ctx.supabase
    .from('issue_updates')
    .select('*, author:profiles!issue_updates_author_id_fkey(id, full_name, role)')
    .eq('issue_id', id)
    .eq('is_internal', false)
    .order('created_at', { ascending: true });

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

  const canReopen = isReopenEligible(
    issue.status as IssueStatus,
    issue.resolved_at
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/my-reports"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-civic-subtle hover:text-civic-heavy"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Reports
        </Link>
        {canReopen && (
          <ReopenIssueModal issueId={issue.id} ticketNumber={issue.ticket_number} />
        )}
      </div>

      <Card>
        <CardHeader className="border-b border-civic-border space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <TicketNumber value={issue.ticket_number} size="md" />
            <StatusBadge status={issue.status as IssueStatus} />
            <PriorityBadge priority={issue.priority as IssuePriority} />
            <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-civic-subtle">
              {issue.category}
            </span>
          </div>
          <CardTitle className="text-xl sm:text-2xl">{issue.title}</CardTitle>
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
        </CardHeader>

        <CardContent className="p-6 space-y-6">
          <LifecycleStepper status={issue.status as IssueStatus} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-civic-subtle mb-1.5">
                  Complaint Description
                </h3>
                <p className="text-sm text-civic-heavy whitespace-pre-line leading-relaxed rounded-xl border border-civic-border bg-slate-50/60 p-4">
                  {issue.description}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-civic-subtle mb-2">
                  Submitted Defect Photographs
                </h3>
                <SignedPhotoGallery
                  photos={signedPhotos}
                  emptyText="No initial defect photographs were attached."
                />
              </div>

              {(issue.resolution_notes || signedResolutionPhotos.length > 0) && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Resolution Documentation
                  </h3>
                  {issue.resolution_notes && (
                    <p className="text-sm text-emerald-950 whitespace-pre-line">
                      {issue.resolution_notes}
                    </p>
                  )}
                  {signedResolutionPhotos.length > 0 && (
                    <SignedPhotoGallery photos={signedResolutionPhotos} />
                  )}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-civic-border bg-slate-50 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-civic-subtle flex items-center gap-1.5">
                  <Wrench className="h-3.5 w-3.5 text-civic-blue" />
                  Maintenance Dispatch
                </h3>
                <div className="text-sm space-y-1">
                  <p className="font-semibold text-civic-heavy">
                    {issue.assigned_department || 'Pending Department Assignment'}
                  </p>
                  {issue.assigned_to_name && (
                    <p className="text-xs text-civic-subtle">
                      Lead Contact: <span className="font-medium text-civic-heavy">{issue.assigned_to_name}</span>
                    </p>
                  )}
                </div>
              </div>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Activity Timeline</CardTitle>
                  <CardDescription className="text-xs">
                    Chronological history of ticket milestones
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(updates ?? []).map((u) => (
                    <div key={u.id} className="border-l-2 border-civic-border pl-3 space-y-0.5">
                      <p className="text-xs font-semibold text-civic-heavy">
                        {u.update_type.replace('_', ' ')}
                        {u.new_status ? ` → ${u.new_status}` : ''}
                      </p>
                      {u.comment && (
                        <p className="text-xs text-civic-subtle leading-relaxed">{u.comment}</p>
                      )}
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(u.created_at)}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
