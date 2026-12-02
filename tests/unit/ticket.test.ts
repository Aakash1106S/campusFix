import { describe, it, expect } from 'vitest';
import { formatTicketNumber, formatDateTime } from '@/lib/utils';

describe('formatTicketNumber', () => {
  it('formats sequential numbers into CF-YYYY-XXXX format', () => {
    expect(formatTicketNumber(1, 2026)).toBe('CF-2026-0001');
    expect(formatTicketNumber(42, 2026)).toBe('CF-2026-0042');
    expect(formatTicketNumber(1042, 2026)).toBe('CF-2026-1042');
  });

  it('handles large sequence numbers gracefully', () => {
    expect(formatTicketNumber(99999, 2026)).toBe('CF-2026-99999');
  });
});

describe('formatDateTime', () => {
  it('formats an ISO date string to readable format', () => {
    const formatted = formatDateTime('2026-11-30T10:00:00Z');
    expect(formatted).toContain('2026');
    expect(formatted).toContain('Nov');
  });
});
