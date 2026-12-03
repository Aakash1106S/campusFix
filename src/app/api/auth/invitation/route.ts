import { NextResponse } from 'next/server';

// The old endpoint changed Auth passwords and global profile roles using the
// service key. Tenant invitation acceptance uses the verified current session.
function retired() {
  return NextResponse.json({ error: 'This invitation workflow is retired. Request a new organisation invitation.' }, { status: 410 });
}

export async function GET() { return retired(); }
export async function POST() { return retired(); }
