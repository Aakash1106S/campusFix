import React from 'react';
import { cn } from '@/lib/utils';

interface TicketNumberProps {
  value: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function TicketNumber({ value, className, size = 'md' }: TicketNumberProps) {
  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-sm px-2.5 py-1',
    lg: 'text-base px-3 py-1.5 font-bold',
  };

  return (
    <code
      className={cn(
        'font-mono font-semibold tabular-nums rounded-md bg-slate-100 text-civic-framing border border-slate-200 inline-flex items-center tracking-tight',
        sizeClasses[size],
        className
      )}
    >
      {value}
    </code>
  );
}
