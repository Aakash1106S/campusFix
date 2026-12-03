import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Lock } from 'lucide-react';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { formatDateTime } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { TicketNumber } from '@/components/shared/ticket-number';
import { AuditExportButton } from '@/components/admin/audit-export-button';
import { PageHeader } from '@/components/shared/page-header';

export default async function AdminAuditPage() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx || ctx.organisation.role !== 'ORG_ADMIN') {
    redirect('/admin/select-organisation');
  }

  const { data: logs } = await ctx.supabase
    .from('issue_updates')
    .select(
      `
      *,
      issue:issues!issue_updates_issue_id_fkey(id, ticket_number, title),
      author:profiles!issue_updates_author_id_fkey(id, full_name, role)
    `
    )
    .eq('organisation_id', ctx.organisation.organisationId)
    .order('created_at', { ascending: false })
    .limit(200);

  const entries = logs ?? [];

  const exportRows = entries.map((item) => {
    const issueInfo = item.issue as { ticket_number?: string } | null;
    const authorInfo = item.author as { full_name?: string } | null;
    return {
      id: item.id,
      ticket_number: issueInfo?.ticket_number || item.issue_id,
      actor_name: authorInfo?.full_name || 'System',
      update_type: item.update_type,
      previous_status: item.previous_status,
      new_status: item.new_status,
      is_internal: item.is_internal,
      comment: item.comment,
      created_at: item.created_at,
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Accountability"
        title="Immutable Compliance Audit Ledger"
        description="Tamper-protected chronological history of every issue submission, transition, assignment, and note."
        actions={<AuditExportButton rows={exportRows} />}
      />

      <Card>
        <CardContent className="p-0">
          <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-civic-border bg-slate-50 text-xs font-semibold uppercase tracking-wider text-civic-subtle">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-civic-border">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-civic-subtle">
                    No audit records logged yet.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const issueInfo = entry.issue as {
                    id?: string;
                    ticket_number?: string;
                    title?: string;
                  } | null;
                  const authorInfo = entry.author as {
                    full_name?: string;
                    role?: string;
                  } | null;

                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-civic-subtle tabular-nums">
                        {formatDateTime(entry.created_at)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {issueInfo?.id && issueInfo?.ticket_number ? (
                          <Link href={`/admin/issues/${issueInfo.id}`}>
                            <TicketNumber value={issueInfo.ticket_number} size="sm" />
                          </Link>
                        ) : (
                          <span className="font-mono text-xs">{entry.issue_id}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-civic-heavy">
                          {authorInfo?.full_name || 'System'}
                        </p>
                        <p className="text-[11px] text-civic-subtle">{authorInfo?.role}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-civic-heavy">
                            {entry.update_type}
                          </span>
                          {entry.is_internal && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              <Lock className="h-2.5 w-2.5" />
                              INTERNAL
                            </span>
                          )}
                        </div>
                        {entry.previous_status && entry.new_status && (
                          <p className="text-[11px] text-civic-subtle mt-1">
                            {entry.previous_status} → {entry.new_status}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-civic-heavy max-w-md">
                        {entry.comment || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
          <div className="divide-y divide-civic-border md:hidden">
            {entries.length === 0 ? (
              <p className="p-8 text-center text-sm text-civic-subtle">
                No audit records logged yet.
              </p>
            ) : (
              entries.map((entry) => {
                const issueInfo = entry.issue as {
                  id?: string;
                  ticket_number?: string;
                } | null;
                const authorInfo = entry.author as {
                  full_name?: string;
                  role?: string;
                } | null;
                return (
                  <article key={entry.id} className="space-y-2.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {issueInfo?.id && issueInfo.ticket_number ? (
                        <Link href={`/admin/issues/${issueInfo.id}`}>
                          <TicketNumber value={issueInfo.ticket_number} size="sm" />
                        </Link>
                      ) : (
                        <span className="font-mono text-xs">{entry.issue_id}</span>
                      )}
                      <span className="text-[11px] text-civic-subtle tabular-nums">
                        {formatDateTime(entry.created_at)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-civic-heavy">
                        {entry.update_type}
                      </span>
                      {entry.is_internal && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          <Lock className="h-2.5 w-2.5" />
                          INTERNAL
                        </span>
                      )}
                      {entry.previous_status && entry.new_status && (
                        <span className="text-[11px] text-civic-subtle">
                          {entry.previous_status} → {entry.new_status}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-civic-subtle">
                      {authorInfo?.full_name || 'System'}
                      {authorInfo?.role ? ` · ${authorInfo.role}` : ''}
                    </p>
                    {entry.comment && (
                      <p className="break-words text-sm leading-5 text-civic-heavy">
                        {entry.comment}
                      </p>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
