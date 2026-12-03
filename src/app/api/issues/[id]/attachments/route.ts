import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';

const attachSchema = z.object({
  photo_urls: z.array(z.string().min(1)).max(3),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = attachSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid photo paths' }, { status: 400 });
  }

  const { data: issue, error: issueError } = await ctx.supabase
    .from('issues')
    .select('id, reporter_id, status')
    .eq('id', id)
    .eq('organisation_id', ctx.organisation.organisationId)
    .single();

  if (issueError || !issue) {
    return NextResponse.json({ error: 'Issue not found or unauthorized' }, { status: 404 });
  }
  if (issue.reporter_id !== ctx.userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (issue.status !== 'REPORTED') {
    return NextResponse.json(
      { error: 'Initial evidence can only be attached while the issue is reported.' },
      { status: 400 }
    );
  }

  const expectedPrefixes = [`organisations/${ctx.organisation.organisationId}/issues/${id}/`, `issues/${id}/`];
  const validPaths = parsed.data.photo_urls.every((p) => {
    const prefix = expectedPrefixes.find(item => p.startsWith(item));
    if (!prefix) return false;
    const fileSegment = p.slice(prefix.length);
    return /^[A-Za-z0-9._-]+$/.test(fileSegment) && !fileSegment.includes('..');
  });
  if (!validPaths) {
    return NextResponse.json({ error: 'Invalid storage path prefix for this issue' }, { status: 400 });
  }

  const { data: updated, error } = await ctx.supabase
    .from('issues')
    .update({ photo_urls: parsed.data.photo_urls })
    .eq('id', id)
    .eq('organisation_id', ctx.organisation.organisationId)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ issue: updated });
}
