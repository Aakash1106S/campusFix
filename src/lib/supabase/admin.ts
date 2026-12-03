import 'server-only';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { getServiceRoleKey, getSupabasePublicConfig } from '@/lib/env';

/**
 * Strictly server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Use ONLY for controlled system operations (admin provisioning, account administration).
 */
export function createAdminClient(): SupabaseClient<Database> | null {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminClient() cannot be invoked in the browser.');
  }

  const publicConfig = getSupabasePublicConfig();
  const serviceRoleKey = getServiceRoleKey();

  if (!publicConfig || !serviceRoleKey) {
    return null;
  }

  return createSupabaseClient<Database>(publicConfig.url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
