'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Download, Sparkles, ArrowRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { TicketNumber } from '@/components/shared/ticket-number';
import { StatusBadge } from '@/components/shared/status-badge';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { formatDateTime } from '@/lib/utils';
import type { CategoryRecord, IssueItem, IssuePriority, IssueStatus } from '@/types/app.types';

interface TriageQueueClientProps {
  issues: IssueItem[];
  categories: CategoryRecord[];
}

export function TriageQueueClient({ issues, categories }: TriageQueueClientProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [buildingFilter, setBuildingFilter] = useState('ALL');

  const buildings = useMemo(
    () => Array.from(new Set(issues.map((i) => i.building))).sort(),
    [issues]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.filter((issue) => {
      if (statusFilter !== 'ALL' && issue.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && issue.priority !== priorityFilter) return false;
      if (categoryFilter !== 'ALL' && issue.category !== categoryFilter) return false;
      if (buildingFilter !== 'ALL' && issue.building !== buildingFilter) return false;
      if (q) {
        const hay = `${issue.ticket_number} ${issue.title} ${issue.building} ${issue.room_or_area} ${issue.reporter?.full_name || ''} ${issue.assigned_department || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [issues, search, statusFilter, priorityFilter, categoryFilter, buildingFilter]);

  function exportCsv() {
    const headers = [
      'Ticket Number',
      'Title',
      'Category',
      'Priority',
      'Status',
      'Building',
      'Floor',
      'Room',
      'Assigned Department',
      'Assigned Lead',
      'Reporter',
      'Created At',
    ];
    const escape = (val: string | null | undefined) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = filtered.map((i) =>
      [
        i.ticket_number,
        i.title,
        i.category,
        i.priority,
        i.status,
        i.building,
        i.floor,
        i.room_or_area,
        i.assigned_department,
        i.assigned_to_name,
        i.reporter?.full_name,
        i.created_at,
      ]
        .map(escape)
        .join(',')
    );

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campusfix-issues-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="relative xl:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket, title, building, reporter..."
            className="pl-9"
          />
        </div>

        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Statuses</option>
          <option value="REPORTED">Submitted</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="APPROVED">Approved</option>
          <option value="ASSIGNED">Assigned</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
          <option value="REOPENED">Reopened</option>
          <option value="REJECTED">Rejected</option>
        </Select>

        <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="ALL">All Priorities</option>
          <option value="URGENT">Urgent</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </Select>

        <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </Select>

        <Select value={buildingFilter} onChange={(e) => setBuildingFilter(e.target.value)}>
          <option value="ALL">All Buildings</option>
          {buildings.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </Select>
      </div>

      <div className="flex items-center justify-between text-xs text-civic-subtle">
        <span>
          Showing <strong className="text-civic-heavy tabular-nums">{filtered.length}</strong> of{' '}
          <strong className="text-civic-heavy tabular-nums">{issues.length}</strong> campus reports
        </span>
        <Button type="button" variant="outline" size="sm" onClick={exportCsv} className="gap-1.5">
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="hidden overflow-x-auto xl:block">
            <table className="w-full min-w-[980px] table-fixed text-left text-sm">
            <thead className="border-b border-civic-border bg-slate-50 text-xs font-semibold uppercase tracking-wider text-civic-subtle">
              <tr>
                <th className="w-[130px] px-4 py-3">Ticket</th>
                <th className="w-[34%] px-4 py-3">Issue &amp; Location</th>
                <th className="w-[140px] px-4 py-3">Status &amp; Priority</th>
                <th className="w-[190px] px-4 py-3">Dispatch / AI</th>
                <th className="w-[180px] px-4 py-3">Filed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-civic-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-civic-subtle">
                    No issues match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((issue) => (
                  <tr key={issue.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <TicketNumber value={issue.ticket_number} size="sm" />
                    </td>
                    <td className="max-w-0 px-4 py-3.5">
                      <p className="font-semibold text-civic-heavy truncate">{issue.title}</p>
                      <p className="text-xs text-civic-subtle truncate">
                        {issue.building} • {issue.floor} • {issue.room_or_area}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {issue.category} • By {issue.reporter?.full_name || 'Student'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1.5">
                        <StatusBadge status={issue.status as IssueStatus} />
                        <PriorityBadge priority={issue.priority as IssuePriority} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {issue.assigned_department ? (
                        <div>
                          <p className="font-medium text-civic-heavy">
                            {issue.assigned_department}
                          </p>
                          {issue.assigned_to_name && (
                            <p className="text-civic-subtle">{issue.assigned_to_name}</p>
                          )}
                        </div>
                      ) : issue.ai_suggested_department ? (
                        <span className="inline-flex items-center gap-1 text-cyan-800 bg-cyan-50 border border-cyan-200 rounded-full px-2 py-0.5 text-[11px] font-medium">
                          <Sparkles className="h-3 w-3" />
                          AI: {issue.ai_suggested_department}
                        </span>
                      ) : (
                        <span className="text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs text-civic-subtle tabular-nums">
                        {formatDateTime(issue.created_at)}
                      </p>
                      <Link
                        href={`/admin/issues/${issue.id}`}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-civic-blue hover:underline"
                      >
                        Triage
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            </table>
          </div>
          <div className="divide-y divide-civic-border xl:hidden">
            {filtered.length === 0 ? (
              <p className="p-8 text-center text-sm text-civic-subtle">
                No issues match the selected filters.
              </p>
            ) : (
              filtered.map((issue) => (
                <Link
                  key={issue.id}
                  href={`/admin/issues/${issue.id}`}
                  className="block space-y-3 p-4 transition-colors hover:bg-slate-50"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <TicketNumber value={issue.ticket_number} size="sm" />
                    <StatusBadge status={issue.status as IssueStatus} />
                    <PriorityBadge priority={issue.priority as IssuePriority} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-civic-heavy">{issue.title}</p>
                    <p className="mt-1 text-xs text-civic-subtle">
                      {issue.building} · {issue.floor} · {issue.room_or_area}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="min-w-0 truncate text-civic-subtle">
                      {issue.assigned_department || 'Unassigned'}
                    </span>
                    <span className="shrink-0 font-medium text-civic-blue">
                      Open triage <ArrowRight className="ml-1 inline h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
