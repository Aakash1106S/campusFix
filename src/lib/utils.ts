import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats a sequential ticket number with human-readable prefix
 * Example: formatTicketNumber(1042) => "CF-2026-1042"
 */
export function formatTicketNumber(seq: number, year: number = new Date().getFullYear()): string {
  return `CF-${year}-${String(seq).padStart(4, '0')}`;
}

/**
 * Formats ISO date string to readable format
 * Example: formatDateTime("2026-11-30T10:00:00Z") => "Nov 30, 2026, 10:00 AM"
 */
export function formatDateTime(dateInput: string | Date): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}
