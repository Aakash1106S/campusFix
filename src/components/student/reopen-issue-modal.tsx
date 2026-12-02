'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { RotateCcw, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

interface ReopenIssueModalProps {
  issueId: string;
  ticketNumber: string;
}

export function ReopenIssueModal({ issueId, ticketNumber }: ReopenIssueModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleReopen(e: React.FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 5) {
      setError('Please describe why the issue needs further attention (min 5 characters).');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/issues/${issueId}/reopen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      });

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Could not reopen ticket.');
        setSubmitting(false);
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setError('Network error while reopening ticket.');
      setSubmitting(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="gap-2 border-orange-300 text-orange-700 hover:bg-orange-50"
      >
        <RotateCcw className="h-4 w-4" />
        Reopen Issue
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !submitting && setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-civic-border bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-civic-heavy">
                Reopen {ticketNumber}
              </h3>
              <p className="text-xs text-civic-subtle">
                If the defect remains unresolved or recurred within 7 days of closure, explain what is still broken so administrators can re-dispatch maintenance.
              </p>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleReopen} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reopen-reason" className="block text-sm font-medium text-civic-heavy">
                  Reopen Justification
                </label>
                <Textarea
                  id="reopen-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe what is still malfunctioning..."
                  rows={3}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting} className="gap-1.5">
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirm Reopen
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
