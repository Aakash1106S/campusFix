import { createHash, randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getPlatformOwnerContext } from '@/lib/auth/platform-owner';
import { sendOrganisationInvitation } from '@/lib/email/organisation-invitation';

const schema = z.object({ decision: z.enum(['APPROVE', 'REJECT']), reason: z.string().trim().max(1000).optional(), verified: z.boolean().optional() });
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const ctx = await getPlatformOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = z.string().uuid().safeParse((await params).id);
  if (!id.success) return NextResponse.json({ error: 'Invalid application.' }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success || (parsed.data.decision === 'REJECT' && (parsed.data.reason?.length ?? 0) < 5) || (parsed.data.decision === 'APPROVE' && parsed.data.verified !== true)) return NextResponse.json({ error: 'Verification or a rejection reason is required.' }, { status: 400 });
  const token = parsed.data.decision === 'APPROVE' ? randomBytes(32).toString('hex') : null;
  const { data, error } = await ctx.supabase.rpc('owner_decide_organisation_application', {
    p_application_id: id.data, p_approve: Boolean(token),
    p_token_hash: token ? createHash('sha256').update(token).digest('hex') : null,
    p_reason: parsed.data.reason ?? null,
    p_verified: parsed.data.verified === true,
  });
  if (error || !data?.[0]) return NextResponse.json({ error: 'The application could not be reviewed.' }, { status: 409 });
  if (!token) return NextResponse.json({ status: 'REJECTED' });
  const record = data[0];
  const sent = record.invite_email ? await sendOrganisationInvitation(record.invite_email, token) : false;
  return NextResponse.json({ status: 'APPROVED', organisationId: record.organisation_id, invitationId: record.invitation_id, delivery: sent ? 'sent' : 'pending' }, { status: sent ? 200 : 202 });
}
