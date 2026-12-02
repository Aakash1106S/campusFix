import React from 'react';
import { cn } from '@/lib/utils';
import type { IssueStatus } from '@/types/app.types';

interface StatusConfig {
  label: string;
  bg: string;
  text: string;
  dot: string;
}

const STATUS_MAP: Record<IssueStatus, StatusConfig> = {
  REPORTED: {
    label: 'Submitted',
    bg: 'bg-blue-50 border-blue-200',
    text: 'text-blue-700',
    dot: 'bg-blue-600',
  },
  UNDER_REVIEW: {
    label: 'Under Review',
    bg: 'bg-indigo-50 border-indigo-200',
    text: 'text-indigo-700',
    dot: 'bg-indigo-600',
  },
  APPROVED: {
    label: 'Approved',
    bg: 'bg-teal-50 border-teal-200',
    text: 'text-teal-700',
    dot: 'bg-teal-600',
  },
  ACKNOWLEDGED: {
    label: 'Approved',
    bg: 'bg-emerald-50 border-emerald-200',
    text: 'text-emerald-700',
    dot: 'bg-emerald-600',
  },
  ASSIGNED: {
    label: 'Assigned',
    bg: 'bg-purple-50 border-purple-200',
    text: 'text-purple-700',
    dot: 'bg-purple-600',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    bg: 'bg-amber-50 border-amber-200',
    text: 'text-amber-800',
    dot: 'bg-amber-500 animate-pulse',
  },
  RESOLVED: {
    label: 'Resolved',
    bg: 'bg-green-50 border-green-200',
    text: 'text-green-700',
    dot: 'bg-green-600',
  },
  REJECTED: {
    label: 'Rejected',
    bg: 'bg-rose-50 border-rose-200',
    text: 'text-rose-700',
    dot: 'bg-rose-600',
  },
  REOPENED: {
    label: 'Reopened',
    bg: 'bg-orange-50 border-orange-200',
    text: 'text-orange-700',
    dot: 'bg-orange-600',
  },
};

interface StatusBadgeProps {
  status: IssueStatus;
  className?: string;
  showDot?: boolean;
}

export function StatusBadge({ status, className, showDot = true }: StatusBadgeProps) {
  const config = STATUS_MAP[status] || STATUS_MAP.REPORTED;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border tracking-wide uppercase',
        config.bg,
        config.text,
        className
      )}
    >
      {showDot && <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', config.dot)} />}
      <span>{config.label}</span>
    </span>
  );
}
