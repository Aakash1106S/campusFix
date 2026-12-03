import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(process.cwd(), 'supabase/migrations/20261202000003_campusfix_schema_recovery.sql'),
  'utf8'
);

describe('CampusFix database recovery migration', () => {
  it('does not contain destructive schema-reset operations', () => {
    expect(migration).not.toMatch(/\bDROP\s+(TABLE|SCHEMA)\b/i);
    expect(migration).not.toMatch(/\bTRUNCATE\b/i);
    expect(migration).not.toMatch(/\bDELETE\s+FROM\s+public\.(profiles|issues|assignments|issue_updates|issue_groups|issue_group_members|notifications)\b/i);
  });

  it('requires the confirmed baseline explicitly', () => {
    expect(migration).toContain('required table public.% is missing');
    expect(migration).toContain('issue_updates.author_id');
    expect(migration).toContain('issues_category_fkey');
  });

  it('contains fail-closed active/verified eligibility', () => {
    expect(migration).toContain('is_current_user_active_verified');
    expect(migration).toContain('u.email_confirmed_at IS NOT NULL');
    expect(migration).toContain('p.is_active IS TRUE');
  });

  it('protects role escalation and student issue mutations', () => {
    expect(migration).toContain('unsupported third role');
    expect(migration).toContain('Issue category must reference an active category');
    expect(migration).toContain('core issue identity and report metadata are immutable');
    expect(migration).toContain('Tampering blocked: students cannot modify protected issue fields');
  });

  it('covers reopen, internal notes, notifications and storage isolation', () => {
    expect(migration).toMatch(/INTERVAL\s+'7 days'/i);
    expect(migration).toContain('is_internal IS FALSE');
    expect(migration).toContain('Only the active notification recipient');
    expect(migration).toContain("'^issues/");
  });

  it('includes signup and ticket trigger recovery', () => {
    expect(migration).toContain('on_auth_user_created');
    expect(migration).toContain('DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users');
    expect(migration).toContain('tr_generate_ticket_number');
    expect(migration).toContain('NEW.ticket_number');
  });

  it('initializes newly added audit context without rewriting immutable legacy rows', () => {
    expect(migration).toMatch(/ADD COLUMN IF NOT EXISTS actor_context TEXT DEFAULT 'USER'/);
  });

  it('validates the complete enum inventory', () => {
    expect(migration).toContain("('issue_category','ELECTRICAL')");
    expect(migration).toContain("('issue_status','APPROVED')");
    expect(migration).toContain("('group_status','DISMISSED')");
  });

  it('provides atomic rate limiting and rate-limit cleanup', () => {
    expect(migration).toContain('consume_api_rate_limit');
    expect(migration).toContain('ON CONFLICT (subject_id, action, window_started_at)');
    expect(migration).toContain('cleanup_campusfix_retention');
  });

  it('leaves direct issue deletion denied for normal application access', () => {
    expect(migration).toContain('CREATE POLICY "issues_delete_policy"');
    expect(migration).toContain('USING (FALSE)');
  });
});
