import { NextResponse, type NextRequest } from 'next/server';

export function GET(request: NextRequest) {
  const destination = request.nextUrl.clone();
  destination.pathname = '/admin/register';
  return NextResponse.redirect(destination);
}
