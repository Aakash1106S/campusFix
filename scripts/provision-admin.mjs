#!/usr/bin/env node
/**
 * Controlled Admin Provisioning Script
 * Usage:
 *   node scripts/provision-admin.mjs --email admin@kalvium.community --password "..." --name "Campus Director"
 *   or to promote an existing verified user:
 *   node scripts/provision-admin.mjs --email existing@example.com
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment or .env.local.
 */
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

async function main() {
  loadEnvLocal();
  const args = parseArgs(process.argv.slice(2));
  const email = args.email?.trim();
  const password = args.password?.trim();
  const fullName = args.name?.trim() || 'Kalvium Facilities Admin';

  if (!email) {
    console.error('Error: --email is required.');
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.');
    process.exit(1);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Check if profile already exists
  const { data: existingProfile } = await adminClient
    .from('profiles')
    .select('id, email, role')
    .eq('email', email)
    .maybeSingle();

  let userId = existingProfile?.id;

  if (!userId) {
    if (!password || password.length < 8) {
      console.error('Error: User does not exist yet. Provide --password (min 8 chars) to create them.');
      process.exit(1);
    }

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createError || !created.user) {
      console.error('Failed to create auth user:', createError?.message);
      process.exit(1);
    }
    userId = created.user.id;
  }

  const { error: updateError } = await adminClient
    .from('profiles')
    .update({ role: 'ADMIN', is_active: true, full_name: fullName })
    .eq('id', userId);

  if (updateError) {
    console.error('Failed to assign ADMIN role:', updateError.message);
    process.exit(1);
  }

  console.log(`Success: ${email} (id: ${userId}) is now provisioned as ADMIN.`);
}

main();
