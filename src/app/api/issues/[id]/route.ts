import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { adminIssueUpdateSchema } from '@/lib/validations/issue';
import { isValidStatusTransition } from '@/lib/workflow';
import type { IssueStatus } from '@/types/app.types';
import type { Database } from '@/types/database.types';

async function resolveSignedUrls(
  supabase: NonNullable<Awaited<ReturnType<typeof getAuthenticatedContext>>>['supabase'],
  paths: string[]
): Promise<{ path: string; url: string }[]> {
  if (!paths || paths.length === 0) return [];
  const results = await Promise.all(
    paths.map(async (path) => {
      const { data } = await supabase.storage
        .from('issue-attachments')
        .createSignedUrl(path, 3600);
      return data?.signedUrl ? { path, url: data.signedUrl } : null;
    })
  );
  return results.filter((item): item is { path: string; url: string } => item !== null);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  const { data: issue, error } = await ctx.supabase
    .from('issues')
    .select(
      '*, reporter:profiles!issues_reporter_id_fkey(id, full_name, email, student_id_number, phone_number)'
    )
    .eq('id', id)
    .single();

  if (error || !issue) {
    return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
  }

  const [{ data: updates }, { data: assignments }, photoSigned, resolutionPhotoSigned] =
    await Promise.all([
      ctx.supabase
        .from('issue_updates')
        .select('*, author:profiles!issue_updates_author_id_fkey(id, full_name, role)')
        .eq('issue_id', id)
        .order('created_at', { ascending: true }),
      ctx.supabase
        .from('assignments')
        .select('*, assigned_by_profile:profiles!assignments_assigned_by_fkey(id, full_name)')
        .eq('issue_id', id)
        .order('assigned_at', { ascending: false }),
      resolveSignedUrls(ctx.supabase, issue.photo_urls ?? []),
      resolveSignedUrls(ctx.supabase, issue.resolution_photo_urls ?? []),
    ]);

  return NextResponse.json({
    issue,
    updates: updates ?? [],
    assignments: assignments ?? [],
    signedPhotos: photoSigned,
    signedResolutionPhotos: resolutionPhotoSigned,
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (ctx.profile.role !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Forbidden: Only campus administrators may modify issue state.' },
      { status: 403 }
    );
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = adminIssueUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await ctx.supabase
    .from('issues')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Issue not found' }, { status: 404 });
  }

  const data = parsed.data;
  const targetStatus = (data.status ?? existing.status) as IssueStatus;

  if (data.status && !isValidStatusTransition(existing.status as IssueStatus, targetStatus)) {
    return NextResponse.json(
      {
        error: `Invalid status transition from ${existing.status} to ${targetStatus}.`,
      },
      { status: 400 }
    );
  }

  if (
    targetStatus === 'REJECTED' &&
    (!data.resolution_notes || data.resolution_notes.trim().length < 5) &&
    !existing.resolution_notes
  ) {
    return NextResponse.json(
      { error: 'A rejection reason (minimum 5 characters) is required when rejecting a report.' },
      { status: 400 }
    );
  }

  if (
    targetStatus === 'RESOLVED' &&
    (!data.resolution_notes || data.resolution_notes.trim().length < 5) &&
    !existing.resolution_notes
  ) {
    return NextResponse.json(
      { error: 'Resolution notes (minimum 5 characters) are required to mark an issue resolved.' },
      { status: 400 }
    );
  }

  const updatePayload: Database['public']['Tables']['issues']['Update'] = {};
  if (data.status) updatePayload.status = data.status;
  if (data.priority) updatePayload.priority = data.priority;
  if (data.category) updatePayload.category = data.category;
  if (data.assigned_department !== undefined) {
    updatePayload.assigned_department = data.assigned_department || null;
  }
  if (data.assigned_to_name !== undefined) {
    updatePayload.assigned_to_name = data.assigned_to_name || null;
  }
  if (data.resolution_notes !== undefined) {
    updatePayload.resolution_notes = data.resolution_notes || null;
  }
  if (data.resolution_photo_urls !== undefined) {
    updatePayload.resolution_photo_urls = data.resolution_photo_urls;
  }
  if (data.ai_override) {
    updatePayload.ai_status = 'OVERRIDDEN';
  }
  if (data.status === 'RESOLVED' && existing.status !== 'RESOLVED') {
    updatePayload.resolved_at = new Date().toISOString();
  }

  let updatedIssue = existing;
  if (Object.keys(updatePayload).length > 0) {
    const { data: updated, error: updateError } = await ctx.supabase
      .from('issues')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (updateError || !updated) {
      return NextResponse.json(
        { error: updateError?.message || 'Failed to update issue' },
        { status: 400 }
      );
    }
    updatedIssue = updated;
  }

  // Record assignment history row if department or assignee was dispatched
  if (
    (data.assigned_department && data.assigned_department !== existing.assigned_department) ||
    (data.assigned_to_name && data.assigned_to_name !== existing.assigned_to_name)
  ) {
    await ctx.supabase.from('assignments').insert({
      issue_id: id,
      department: data.assigned_department || existing.assigned_department || 'General Facilities Maintenance',
      assigned_person_name: data.assigned_to_name ?? existing.assigned_to_name ?? null,
      assigned_person_contact: data.assigned_person_contact ?? null,
      assigned_by: ctx.userId,
      notes: data.assignment_notes ?? null,
    });
  }

  // Audit rows are written only through the database's controlled SECURITY DEFINER RPC.
  if (data.comment && data.comment.trim().length > 0) {
    const { error: noteError } = await ctx.supabase.rpc('add_issue_note', {
      p_issue_id: id,
      p_comment: data.comment.trim(),
      p_is_internal: data.is_internal,
    });
    if (noteError) {
      return NextResponse.json({ error: 'Failed to record issue note.' }, { status: 400 });
    }
  }

  return NextResponse.json({ issue: updatedIssue });
}
