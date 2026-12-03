import { NextResponse } from 'next/server';

// The legacy global-role provisioning workflow is retired. Tenant invitations
// are issued through /api/organisation-invitations with membership checks.
function retired() {
  return NextResponse.json({ error: 'This invitation workflow is retired. Use organisation administrator invitations.' }, { status: 410 });
}

export async function GET() { return retired(); }
export async function POST() { return retired(); }
