import { createHash, randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getPlatformOwnerContext } from '@/lib/auth/platform-owner';
import { sendOrganisationInvitation } from '@/lib/email/organisation-invitation';

const schema = z.object({
  email: z.string().trim().email().max(254),
  verified: z.literal(true),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (request.headers.get('origin') !== request.nextUrl.origin) {
    return NextResponse.json(
      { error: 'Invalid request origin.' },
      { status: 403 }
    );
  }

  const ctx = await getPlatformOwnerContext();

  if (!ctx) {
    return NextResponse.json(
      { error: 'Unauthorized.' },
      { status: 401 }
    );
  }

  const id = z.string().uuid().safeParse((await params).id);

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON.' },
      { status: 400 }
    );
  }

  const parsed = schema.safeParse(body);

  if (!id.success || !parsed.success) {
    return NextResponse.json(
      { error: 'Valid email and independent verification required.' },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const token = randomBytes(32).toString('hex');

  const { data, error } = await ctx.supabase.rpc(
    'owner_invite_first_admin',
    {
      p_organisation_id: id.data,
      p_email: email,
      p_token_hash: createHash('sha256').update(token).digest('hex'),
      p_verified: true,
    }
  );

  if (error || !data) {
    return NextResponse.json(
      { error: 'Administrator invitation could not be created.' },
      { status: 409 }
    );
  }

  const sent = await sendOrganisationInvitation(email, token);

  return NextResponse.json(
    {
      invitationId: data,
      delivery: sent ? 'sent' : 'pending',
    },
    { status: sent ? 201 : 202 }
  );
}
