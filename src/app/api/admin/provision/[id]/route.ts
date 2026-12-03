import { NextResponse } from 'next/server';

// Retired global invitations must never grant or revoke tenant authority.
export async function DELETE() {
  return NextResponse.json({ error: 'This invitation workflow is retired. Use organisation administrator invitations.' }, { status: 410 });
}
