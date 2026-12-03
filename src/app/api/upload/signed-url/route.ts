import { NextResponse, type NextRequest } from 'next/server';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { signedUrlRequestSchema } from '@/lib/validations/issue';
import { isWithinRateLimit } from '@/lib/security/rate-limit';

const MIME_TO_EXT: Record<'image/jpeg' | 'image/png' | 'image/webp', string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function POST(request: NextRequest) {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = signedUrlRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { action, issueId, contentType, path } = parsed.data;

  // Verify authorization on the referenced issue via RLS
  const { data: issue, error: issueError } = await ctx.supabase
    .from('issues')
    .select('id, reporter_id, status')
    .eq('id', issueId)
    .eq('organisation_id', ctx.organisation.organisationId)
    .single();

  if (issueError || !issue) {
    return NextResponse.json({ error: 'Issue not found or unauthorized' }, { status: 404 });
  }

  const isOwner = issue.reporter_id === ctx.userId;
  const isAdmin = ctx.organisation.role === 'ORG_ADMIN';

  if (!isOwner && !isAdmin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (action === 'upload') {
    if (!isAdmin && issue.status !== 'REPORTED') {
      return NextResponse.json(
        { error: 'Students may upload evidence only while the issue is reported.' },
        { status: 400 }
      );
    }
    if (!(await isWithinRateLimit(ctx.supabase, 'attachment_upload'))) {
      return NextResponse.json({ error: 'Too many upload requests. Please try again shortly.' }, { status: 429 });
    }
    if (!contentType) {
      return NextResponse.json({ error: 'contentType is required for upload.' }, { status: 400 });
    }
    const ext = MIME_TO_EXT[contentType];
    const objectPath = `organisations/${ctx.organisation.organisationId}/issues/${issueId}/${crypto.randomUUID()}.${ext}`;

    const { data, error } = await ctx.supabase.storage
      .from('issue-attachments')
      .createSignedUploadUrl(objectPath);

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || 'Unable to generate upload URL' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      path: objectPath,
      token: data.token,
      signedUrl: data.signedUrl,
    });
  }

  // Legacy paths are retained for reading during the verified copy migration.
  const prefixes = [`organisations/${ctx.organisation.organisationId}/issues/${issueId}/`, `issues/${issueId}/`];
  const prefix = prefixes.find(item => path?.startsWith(item));
  const relativeFile = path && prefix ? path.slice(prefix.length) : '';
  if (
    !path ||
    !relativeFile ||
    !/^[A-Za-z0-9._-]+$/.test(relativeFile) ||
    relativeFile.includes('..')
  ) {
    return NextResponse.json({ error: 'Invalid attachment path for this issue.' }, { status: 400 });
  }

  const { data, error } = await ctx.supabase.storage
    .from('issue-attachments')
    .createSignedUrl(path, 300);

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Unable to generate signed view URL' },
      { status: 400 }
    );
  }

  return NextResponse.json({ signedUrl: data.signedUrl });
}
