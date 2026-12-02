'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, X, Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { TicketNumber } from '@/components/shared/ticket-number';
import { StatusBadge } from '@/components/shared/status-badge';
import type { IssueStatus } from '@/types/app.types';

interface IssueSummary {
  id: string;
  ticket_number: string;
  title: string;
  description: string;
  category: string;
  status: string;
  building: string;
  floor: string;
  room_or_area: string;
  created_at: string;
}

export interface DuplicateGroupRecord {
  id: string;
  group_title: string;
  ai_confidence_score: number | null;
  status: 'PROPOSED' | 'CONFIRMED' | 'DISMISSED';
  created_at: string;
  primary_issue: IssueSummary | null;
  members: { id: string; issue: IssueSummary | null }[];
}

interface DuplicatesConsoleProps {
  initialGroups: DuplicateGroupRecord[];
}

export function DuplicatesConsole({ initialGroups }: DuplicatesConsoleProps) {
  const router = useRouter();
  const [groups, setGroups] = useState<DuplicateGroupRecord[]>(initialGroups);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function decide(groupId: string, status: 'CONFIRMED' | 'DISMISSED') {
    setBusyId(groupId);
    try {
      const res = await fetch(`/api/admin/duplicates/${groupId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setGroups((prev) =>
          prev.map((g) => (g.id === groupId ? { ...g, status } : g))
        );
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  if (groups.length === 0) {
    return (
      <Card>
        <CardContent className="p-10 text-center space-y-2">
          <Sparkles className="mx-auto h-8 w-8 text-civic-cyan" />
          <h3 className="text-base font-semibold text-civic-heavy">
            No Duplicate Clusters Flagged
          </h3>
          <p className="text-xs text-civic-subtle max-w-md mx-auto">
            When multiple students report similar defects in the same campus building, Gemini proposes a duplicate cluster here for administrator review.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <Card key={group.id}>
          <CardHeader className="border-b border-civic-border flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <CardTitle className="text-base">{group.group_title}</CardTitle>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                    group.status === 'CONFIRMED'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : group.status === 'DISMISSED'
                        ? 'bg-slate-100 border-slate-200 text-slate-600'
                        : 'bg-cyan-50 border-cyan-200 text-cyan-800'
                  }`}
                >
                  {group.status}
                </span>
              </div>
              <CardDescription className="mt-1">
                AI Similarity Confidence:{' '}
                <strong className="font-mono text-civic-heavy">
                  {group.ai_confidence_score ?? 0}%
                </strong>
              </CardDescription>
            </div>

            {group.status === 'PROPOSED' && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busyId === group.id}
                  onClick={() => void decide(group.id, 'DISMISSED')}
                  className="gap-1.5"
                >
                  <X className="h-3.5 w-3.5" />
                  Dismiss
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyId === group.id}
                  onClick={() => void decide(group.id, 'CONFIRMED')}
                  className="gap-1.5"
                >
                  {busyId === group.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  Confirm Cluster
                </Button>
              </div>
            )}
          </CardHeader>

          <CardContent className="p-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {group.members.map((m, idx) => {
              const issue = m.issue;
              if (!issue) return null;
              const isPrimary = issue.id === group.primary_issue?.id;
              return (
                <div
                  key={m.id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    isPrimary ? 'border-civic-blue bg-blue-50/30' : 'border-civic-border bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TicketNumber value={issue.ticket_number} size="sm" />
                      <StatusBadge status={issue.status as IssueStatus} />
                    </div>
                    <span className="text-[11px] font-bold uppercase text-civic-subtle">
                      {isPrimary ? 'Primary Ticket' : `Candidate #${idx + 1}`}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-civic-heavy">{issue.title}</p>
                  <p className="text-xs text-civic-subtle line-clamp-2">{issue.description}</p>
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-civic-subtle">
                      {issue.building} • {issue.floor} • {issue.room_or_area}
                    </span>
                    <Link
                      href={`/admin/issues/${issue.id}`}
                      className="font-semibold text-civic-blue hover:underline"
                    >
                      Inspect →
                    </Link>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
