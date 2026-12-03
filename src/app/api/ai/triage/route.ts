import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { runAdvisoryTriage } from '@/lib/gemini/triage';
import { isWithinRateLimit } from '@/lib/security/rate-limit';

const triageSchema = z.object({
  issueId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (ctx.organisation.role !== 'ORG_ADMIN') {
    return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
  }
  if (!(await isWithinRateLimit(ctx.supabase, 'ai_triage'))) {
    return NextResponse.json({ error: 'Too many AI triage requests. Please try again shortly.' }, { status: 429 });
  }
  const { data: aiEnabled } = await ctx.supabase.rpc('organisation_ai_enabled', { p_organisation_id: ctx.organisation.organisationId });
  if (aiEnabled !== true) return NextResponse.json({ error: 'AI triage is unavailable for this organisation.' }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = triageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid issueId' }, { status: 400 });
  }

  const [{ data: issue }, { data: categories }] = await Promise.all([
    ctx.supabase.from('issues').select('*').eq('id', parsed.data.issueId).eq('organisation_id', ctx.organisation.organisationId).single(),
    ctx.supabase.from('categories').select('code, name').eq('organisation_id', ctx.organisation.organisationId).eq('is_active', true),
  ]);

  if (!issue) {
    return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
  }

  const result = await runAdvisoryTriage({
    title: issue.title,
    description: issue.description,
    building: issue.building,
    floor: issue.floor,
    roomOrArea: issue.room_or_area,
    availableCategories: categories ?? [],
  });

  const { data: updated, error } = await ctx.supabase
    .from('issues')
    .update({
      ai_status: result.aiStatus,
      ai_suggested_category: result.suggestion?.suggested_category ?? issue.ai_suggested_category,
      ai_suggested_priority: result.suggestion?.suggested_priority ?? issue.ai_suggested_priority,
      ai_summary: result.suggestion?.executive_summary ?? issue.ai_summary,
      ai_suggested_department:
        result.suggestion?.suggested_department ?? issue.ai_suggested_department,
    })
    .eq('id', issue.id)
    .eq('organisation_id', ctx.organisation.organisationId)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    issue: updated,
    aiStatus: result.aiStatus,
    reasoning: result.suggestion?.reasoning ?? null,
  });
}
