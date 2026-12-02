import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

export type RateLimitAction =
  | 'issue_create'
  | 'attachment_upload'
  | 'ai_triage'
  | 'issue_reopen';

/**
 * Uses the forward-only database migration's atomic counter so limits are shared
 * across Vercel instances. A missing/failed limiter fails closed.
 */
export async function isWithinRateLimit(
  supabase: SupabaseClient<Database>,
  action: RateLimitAction
): Promise<boolean> {
  const { data, error } = await supabase.rpc('consume_api_rate_limit', {
    p_action: action,
  });
  return !error && data === true;
}
