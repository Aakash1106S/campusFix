'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, MapPin, ArrowRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { TicketNumber } from '@/components/shared/ticket-number';
import { StatusBadge } from '@/components/shared/status-badge';
import { PriorityBadge } from '@/components/shared/priority-badge';
import { formatDateTime } from '@/lib/utils';
import type { CategoryRecord, IssueItem, IssuePriority, IssueStatus } from '@/types/app.types';

interface MyReportsClientProps {
  issues: IssueItem[];
  categories: CategoryRecord[];
}

export function MyReportsClient({ issues, categories }: MyReportsClientProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.filter((issue) => {
      if (statusFilter !== 'ALL' && issue.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && issue.category !== categoryFilter) return false;
      if (q) {
        const hay = `${issue.ticket_number} ${issue.title} ${issue.building} ${issue.room_or_area}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [issues, search, statusFilter, categoryFilter]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-subtle" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ticket number, title, or building..."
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

        <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-civic-subtle">
              No reports match your current filter criteria.
            </div>
          ) : (
            <div className="divide-y divide-civic-border">
              {filtered.map((issue) => (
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
                      <span className="text-[11px] font-medium text-civic-subtle uppercase">
                        {issue.category}
                      </span>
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
                        {formatDateTime(issue.created_at)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-civic-blue shrink-0">
                    <span>Details</span>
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
