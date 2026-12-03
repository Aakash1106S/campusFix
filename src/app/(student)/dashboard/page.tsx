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
import { getAuthenticatedContext, getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { OrganisationSelector } from '@/components/student/organisation-selector';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/status-badge';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { TicketNumber } from '@/components/shared/ticket-number';
import { PageHeader } from '@/components/shared/page-header';
import { formatDateTime } from '@/lib/utils';
import type { IssuePriority, IssueStatus } from '@/types/app.types';

export default async function StudentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/student/login');
  }
  const tenant = await getTenantAuthenticatedContext();
  if (!tenant) return <OrganisationSelector />;

  const resolvedParams = await searchParams;
  const [{ data: issues }, { data: contacts }] = await Promise.all([
    ctx.supabase.from('issues').select('*')
      .eq('reporter_id', ctx.userId)
      .eq('organisation_id', tenant.organisation.organisationId)
      .order('created_at', { ascending: false }),
    ctx.supabase.rpc('get_organisation_contact', { p_organisation_id: tenant.organisation.organisationId }),
  ]);
  const contact = contacts?.[0];

  const allIssues = issues ?? [];
  const totalCount = allIssues.length;
  const resolvedCount = allIssues.filter((i) => i.status === 'RESOLVED').length;
  const reviewCount = allIssues.filter((i) =>
    ['REPORTED', 'UNDER_REVIEW', 'REOPENED'].includes(i.status)
  ).length;
  const inProgressCount = allIssues.filter((i) =>
    ['APPROVED', 'ACKNOWLEDGED', 'ASSIGNED', 'IN_PROGRESS'].includes(i.status)
  ).length;

  return (
    <div className="space-y-6">
      <OrganisationSelector currentName={tenant.organisation.name} />

      {(contact?.contact_email || contact?.contact_phone) && <aside className="rounded-xl border border-civic-border bg-white p-4 text-sm text-civic-subtle" aria-label="Organisation contact">
        <p className="font-semibold text-civic-heavy">Organisation contact</p>
        {contact.contact_email && <p>{contact.contact_email}</p>}
        {contact.contact_phone && <p>{contact.contact_phone}</p>}
      </aside>}
      {resolvedParams.error === 'admin_only' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>Administrator console access is restricted to authorized campus admin accounts.</span>
        </div>
      )}

      <PageHeader
        eyebrow="Student portal"
        title={`Welcome back, ${ctx.profile.full_name}`}
        description="Track your campus reports and follow their progress through resolution."
        actions={
          <Link href="/report">
            <Button className="gap-2">
              <PlusCircle className="h-4 w-4" />
              Report an Issue
            </Button>
          </Link>
        }
      />

      {/* Real Database Summary Counters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Total reports</span>
              <FileStack className="h-4 w-4 text-civic-blue" />
            </CardDescription>
            <CardTitle className="text-2xl font-medium tracking-[-0.05em] tabular-nums text-civic-heavy">
              {totalCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 text-xs text-civic-subtle">
            Reports you have filed
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Needs review</span>
              <Clock className="h-4 w-4 text-civic-blue" />
            </CardDescription>
            <CardTitle className="text-2xl font-medium tracking-[-0.05em] tabular-nums text-civic-heavy">
              {reviewCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 text-xs text-civic-subtle">
            Submitted or awaiting follow-up
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>In progress</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-medium tracking-[-0.05em] tabular-nums text-civic-heavy">
              {inProgressCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 text-xs text-civic-subtle">
            Assigned or being worked on
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Resolved</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-medium tracking-[-0.05em] tabular-nums text-civic-heavy">
              {resolvedCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 text-xs text-civic-subtle">
            Resolved reports
          </CardContent>
        </Card>
      </div>

      {/* Recent Reports */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-civic-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <CardTitle className="text-lg">Your Recent Reports</CardTitle>
            <CardDescription>
              Current status and assignment details for your reports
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
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between"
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
