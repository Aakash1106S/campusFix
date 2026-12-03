import { NextResponse, type NextRequest } from 'next/server';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { reopenIssueSchema } from '@/lib/validations/issue';
import { isReopenEligible } from '@/lib/workflow';
import type { IssueStatus } from '@/types/app.types';
import { isWithinRateLimit } from '@/lib/security/rate-limit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!(await isWithinRateLimit(ctx.supabase, 'issue_reopen'))) {
    return NextResponse.json({ error: 'Too many reopen requests. Please try again shortly.' }, { status: 429 });
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = reopenIssueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: issue, error: fetchError } = await ctx.supabase
    .from('issues')
    .select('id, reporter_id, status, resolved_at')
    .eq('id', id)
    .eq('organisation_id', ctx.organisation.organisationId)
    .single();

  if (fetchError || !issue) {
    return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
  }

  if (issue.reporter_id !== ctx.userId && ctx.organisation.role !== 'ORG_ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!isReopenEligible(issue.status as IssueStatus, issue.resolved_at)) {
    return NextResponse.json(
      { error: 'Only resolved issues within the 7-day window can be reopened.' },
      { status: 400 }
    );
  }

  const { data: updated, error: updateError } = await ctx.supabase
    .from('issues')
    .update({
      status: 'REOPENED',
      reopened_reason: parsed.data.reason,
      reopened_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('organisation_id', ctx.organisation.organisationId)
    .select('*')
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  return NextResponse.json({ issue: updated });
}
