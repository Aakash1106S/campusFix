import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const schema = z.object({
  name: z.string().trim().min(2).max(200),
  slug: z.string().trim().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens only.'),
  organisationType: z.string().trim().min(2).max(80),
  applicantEmail: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  administratorEmail: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  administratorName: z.string().trim().min(2).max(120),
  contactName: z.string().trim().min(2).max(120),
  contactDesignation: z.string().trim().max(120),
  contactPhone: z.string().trim().max(40),
  estimatedSize: z.string().trim().max(40),
  city: z.string().trim().max(120),
  region: z.string().trim().max(120),
  country: z.string().trim().max(120),
  website: z.union([z.literal(''), z.string().url().max(500).refine(value => /^https?:\/\//i.test(value))]),
  notes: z.string().trim().max(1000),
}).strict();

export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({
      error: 'Please correct the highlighted fields.',
      fieldErrors: parsed.error.flatten().fieldErrors,
    }, { status: 400 });
  }
  const supabase = await createClient();
  if (!supabase) {
    console.error('[organisation-applications] Supabase public configuration is unavailable.');
    return NextResponse.json({ error: 'Application service unavailable.' }, { status: 503 });
  }
  const value = parsed.data;
  const { data, error } = await supabase.rpc('submit_organisation_application', {
    p_name: value.name, p_slug: value.slug, p_type: value.organisationType,
    p_applicant_email: value.applicantEmail, p_admin_email: value.administratorEmail,
    p_details: { contact_name: value.contactName, contact_designation: value.contactDesignation, contact_phone: value.contactPhone, administrator_name: value.administratorName, estimated_size: value.estimatedSize, city: value.city, region: value.region, country: value.country, website: value.website, notes: value.notes },
  });
  if (error) {
    console.error('[organisation-applications] Supabase RPC failed.', { code: error.code || 'unknown' });
    return NextResponse.json({ error: 'Application service unavailable.' }, { status: 503 });
  }
  if (data === 'RATE_LIMITED') return NextResponse.json({ error: 'Too many applications. Please try again later.' }, { status: 429 });
  return NextResponse.json({ message: 'Your application has been received for review.' }, { status: 202 });
}
