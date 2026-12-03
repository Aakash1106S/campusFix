import React from 'react';
import { redirect } from 'next/navigation';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AnalyticsCharts } from '@/components/admin/analytics-charts';
import { PageHeader } from '@/components/shared/page-header';

export default async function AdminAnalyticsPage() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx || ctx.organisation.role !== 'ORG_ADMIN') {
    redirect('/admin/select-organisation');
  }

  const { data: issues } = await ctx.supabase
    .from('issues')
    .select('id, category, building, status, priority, created_at, resolved_at')
    .eq('organisation_id', ctx.organisation.organisationId)
    .order('created_at', { ascending: true });

  const rows = issues ?? [];
  const resolvedRows = rows.filter((r) => r.status === 'RESOLVED' && r.resolved_at);

  const avgResolutionHours =
    resolvedRows.length > 0
      ? Math.round(
          resolvedRows.reduce((acc, r) => {
            const ms =
              new Date(r.resolved_at!).getTime() - new Date(r.created_at).getTime();
            return acc + Math.max(0, ms) / (1000 * 60 * 60);
          }, 0) / resolvedRows.length
        )
      : null;

  const tally = (items: string[]) => {
    const map = new Map<string, number>();
    for (const key of items) {
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  };

  const byCategory = tally(rows.map((r) => r.category));
  const byBuilding = tally(rows.map((r) => r.building));
  const byStatus = tally(rows.map((r) => r.status));
  const byDay = tally(rows.map((r) => r.created_at.slice(0, 10)));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Insights"
        title="Campus Infrastructure Analytics"
        description="All metrics below are computed directly from live PostgreSQL issue records."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs font-semibold uppercase tracking-wider">
              Total Logged Incidents
            </CardDescription>
            <CardTitle className="text-2xl font-medium tabular-nums">{rows.length}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 text-xs text-civic-subtle">
            Cumulative historical complaint count
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs font-semibold uppercase tracking-wider">
              Resolution Rate
            </CardDescription>
            <CardTitle className="text-2xl font-medium tabular-nums text-emerald-700">
              {rows.length > 0
                ? `${Math.round((resolvedRows.length / rows.length) * 100)}%`
                : '0%'}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 text-xs text-civic-subtle">
            {resolvedRows.length} resolved tickets
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs font-semibold uppercase tracking-wider">
              Mean Resolution Time
            </CardDescription>
            <CardTitle className="text-2xl font-medium tabular-nums">
              {avgResolutionHours !== null ? `${avgResolutionHours} hrs` : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 text-xs text-civic-subtle">
            Computed from resolved ticket timestamps
          </CardContent>
        </Card>
      </div>

      <AnalyticsCharts
        byCategory={byCategory}
        byBuilding={byBuilding}
        byStatus={byStatus}
        byDay={byDay}
      />
    </div>
  );
}
