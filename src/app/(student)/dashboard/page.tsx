import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  PlusCircle,
  Clock,
  CheckCircle2,
  FileStack,
  ArrowRight,
  MapPin,
  AlertCircle,
} from 'lucide-react';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/status-badge';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { TicketNumber } from '@/components/shared/ticket-number';
import { formatDateTime } from '@/lib/utils';
import type { IssuePriority, IssueStatus } from '@/types/app.types';

export default async function StudentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login');
  }

  const resolvedParams = await searchParams;
  const { data: issues } = await ctx.supabase
    .from('issues')
    .select('*')
    .eq('reporter_id', ctx.userId)
    .order('created_at', { ascending: false });

  const allIssues = issues ?? [];
  const totalCount = allIssues.length;
  const resolvedCount = allIssues.filter((i) => i.status === 'RESOLVED').length;
  const activeCount = allIssues.filter(
    (i) => !['RESOLVED', 'REJECTED'].includes(i.status)
  ).length;

  return (
    <div className="space-y-6">
      {resolvedParams.error === 'admin_only' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>Administrator console access is restricted to authorized campus admin accounts.</span>
        </div>
      )}

      {/* Welcome & Quick Action Banner */}
      <div className="rounded-2xl border border-civic-border bg-white p-6 shadow-sm flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-civic-cyan">
            Kalvium Campus Maintenance Portal
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-civic-heavy">
            Welcome back, {ctx.profile.full_name}
          </h1>
          <p className="text-sm text-civic-subtle">
            Submit infrastructure defects with location precision and track repairs from review to resolution.
          </p>
        </div>

        <Link href="/report" className="shrink-0">
          <Button size="lg" className="w-full md:w-auto gap-2">
            <PlusCircle className="h-4 w-4" />
            Report an Issue
          </Button>
        </Link>
      </div>

      {/* Real Database Summary Counters */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Total Reported</span>
              <FileStack className="h-4 w-4 text-civic-blue" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums text-civic-heavy">
              {totalCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-civic-subtle">
            All infrastructure complaints you have filed
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Active / In Progress</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums text-civic-heavy">
              {activeCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-civic-subtle">
            Awaiting review, dispatch, or active repair
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Resolved</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums text-civic-heavy">
              {resolvedCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-civic-subtle">
            Completed repairs (7-day reopen protection)
          </CardContent>
        </Card>
      </div>

      {/* Recent Reports */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between border-b border-civic-border pb-4">
          <div>
            <CardTitle className="text-lg">Your Recent Reports</CardTitle>
            <CardDescription>
              Live status updates and assigned maintenance units for your tickets
            </CardDescription>
          </div>
          <Link href="/my-reports">
            <Button variant="outline" size="sm" className="gap-1.5">
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </CardHeader>

        <CardContent className="p-0">
          {allIssues.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-civic-heavy">
                You haven&apos;t submitted any campus reports yet.
              </p>
              <p className="text-xs text-civic-subtle max-w-md mx-auto">
                Spotted a faulty projector, leaking faucet, Wi-Fi dead zone, or broken furniture? File a ticket in less than a minute.
              </p>
              <Link href="/report" className="inline-block pt-1">
                <Button size="sm">File Your First Report</Button>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-civic-border">
              {allIssues.slice(0, 6).map((issue) => (
                <Link
                  key={issue.id}
                  href={`/issues/${issue.id}`}
                  className="flex flex-col gap-3 p-5 hover:bg-slate-50/80 transition-colors sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <TicketNumber value={issue.ticket_number} size="sm" />
                      <StatusBadge status={issue.status as IssueStatus} />
                      <PriorityBadge priority={issue.priority as IssuePriority} />
                    </div>
                    <h3 className="text-sm font-semibold text-civic-heavy truncate">
                      {issue.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-civic-subtle">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-civic-cyan" />
                        {issue.building} • {issue.floor} • {issue.room_or_area}
                      </span>
                      <span className="tabular-nums">
                        Filed {formatDateTime(issue.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold text-civic-blue shrink-0">
                    <span>Track Progress</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
