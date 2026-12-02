import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Inbox,
  ArrowRight,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TicketNumber } from '@/components/shared/ticket-number';
import { StatusBadge } from '@/components/shared/status-badge';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { formatDateTime } from '@/lib/utils';
import type { IssuePriority, IssueStatus } from '@/types/app.types';

export default async function AdminDashboardPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx || ctx.profile.role !== 'ADMIN') {
    redirect('/dashboard');
  }

  const [{ data: issues }, { data: proposedDuplicates }] = await Promise.all([
    ctx.supabase
      .from('issues')
      .select('*, reporter:profiles!issues_reporter_id_fkey(id, full_name, email)')
      .order('created_at', { ascending: false }),
    ctx.supabase
      .from('issue_groups')
      .select('id')
      .eq('status', 'PROPOSED'),
  ]);

  const all = issues ?? [];
  const openTickets = all.filter((i) => !['RESOLVED', 'REJECTED'].includes(i.status));
  const urgentOpen = openTickets.filter((i) => i.priority === 'URGENT' || i.priority === 'HIGH');
  const inProgress = all.filter((i) => i.status === 'IN_PROGRESS' || i.status === 'ASSIGNED');
  const resolved = all.filter((i) => i.status === 'RESOLVED');
  const pendingReview = all.filter((i) =>
    ['REPORTED', 'UNDER_REVIEW', 'REOPENED'].includes(i.status)
  );

  // Real department workload breakdown from database
  const deptCounts = new Map<string, number>();
  for (const item of openTickets) {
    const dept = item.assigned_department || 'Unassigned Queue';
    deptCounts.set(dept, (deptCounts.get(dept) ?? 0) + 1);
  }
  const departmentStats = Array.from(deptCounts.entries()).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-civic-heavy">
            Operations Command Center
          </h1>
          <p className="text-sm text-civic-subtle">
            Live campus-wide infrastructure queue, SLA priorities, and maintenance dispatch.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/admin/duplicates">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-civic-cyan" />
              Duplicates ({proposedDuplicates?.length ?? 0})
            </Button>
          </Link>
          <Link href="/admin/issues">
            <Button size="sm" className="gap-1.5">
              Open Full Triage Queue
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Real Database KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Open Tickets</span>
              <Inbox className="h-4 w-4 text-civic-blue" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums">{openTickets.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-civic-subtle">
            Active across all Kalvium campus zones
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>High / Urgent SLA</span>
              <AlertTriangle className="h-4 w-4 text-rose-600" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums text-rose-700">
              {urgentOpen.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-civic-subtle">
            Priority issues needing immediate dispatch
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Assigned / In Progress</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums">{inProgress.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-civic-subtle">
            Currently dispatched to maintenance teams
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Resolved Tickets</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums text-emerald-700">
              {resolved.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-civic-subtle">
            Verified &amp; closed out of {all.length} total reports
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Needs Triage Queue */}
        <Card className="xl:col-span-2">
          <CardHeader className="border-b border-civic-border flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Incoming &amp; Reopened Triage Queue</CardTitle>
              <CardDescription>
                Reports awaiting review, approval, or dispatch assignment
              </CardDescription>
            </div>
            <Link href="/admin/issues" className="text-xs font-semibold text-civic-blue hover:underline">
              View all ({all.length})
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {pendingReview.length === 0 ? (
              <div className="p-8 text-center text-sm text-civic-subtle">
                All submitted reports have been reviewed or dispatched.
              </div>
            ) : (
              <div className="divide-y divide-civic-border">
                {pendingReview.slice(0, 8).map((issue) => (
                  <Link
                    key={issue.id}
                    href={`/admin/issues/${issue.id}`}
                    className="flex flex-col gap-2.5 p-4 hover:bg-slate-50 transition-colors sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <TicketNumber value={issue.ticket_number} size="sm" />
                        <StatusBadge status={issue.status as IssueStatus} />
                        <PriorityBadge priority={issue.priority as IssuePriority} />
                        {issue.ai_status === 'COMPLETED' && issue.ai_suggested_department && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 border border-cyan-200 px-2 py-0.5 text-[10px] font-semibold text-cyan-800">
                            <Sparkles className="h-2.5 w-2.5" />
                            AI: {issue.ai_suggested_department}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-civic-heavy truncate">
                        {issue.title}
                      </p>
                      <p className="text-xs text-civic-subtle flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-civic-cyan" />
                          {issue.building} • {issue.room_or_area}
                        </span>
                        <span className="tabular-nums">{formatDateTime(issue.created_at)}</span>
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-civic-blue shrink-0">
                      Manage →
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Active Department Distribution */}
        <Card>
          <CardHeader className="border-b border-civic-border">
            <CardTitle className="text-base">Open Load by Department</CardTitle>
            <CardDescription>Real-time open ticket distribution</CardDescription>
          </CardHeader>
          <CardContent className="p-5 space-y-3">
            {departmentStats.length === 0 ? (
              <p className="text-xs text-civic-subtle">No open tickets currently in queue.</p>
            ) : (
              departmentStats.map(([dept, count]) => (
                <div key={dept} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-civic-heavy truncate">{dept}</span>
                    <span className="font-mono font-semibold tabular-nums text-civic-blue">
                      {count}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-civic-blue"
                      style={{
                        width: `${Math.min(100, Math.round((count / Math.max(openTickets.length, 1)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
