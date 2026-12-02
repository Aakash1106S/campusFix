'use client';

import React from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AuditRow {
  id: string;
  ticket_number: string;
  actor_name: string;
  update_type: string;
  previous_status: string | null;
  new_status: string | null;
  is_internal: boolean;
  comment: string | null;
  created_at: string;
}

export function AuditExportButton({ rows }: { rows: AuditRow[] }) {
  function handleExport() {
    const headers = [
      'Timestamp',
      'Ticket',
      'Actor',
      'Type',
      'From Status',
      'To Status',
      'Visibility',
      'Comment',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = rows.map((r) =>
      [
        r.created_at,
        r.ticket_number,
        r.actor_name,
        r.update_type,
        r.previous_status || '',
        r.new_status || '',
        r.is_internal ? 'INTERNAL' : 'PUBLIC',
        r.comment || '',
      ]
        .map(esc)
        .join(',')
    );
    const blob = new Blob([[headers.join(','), ...body].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campusfix-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleExport} className="gap-1.5">
      <Download className="h-3.5 w-3.5" />
      Export Audit CSV
    </Button>
  );
}
