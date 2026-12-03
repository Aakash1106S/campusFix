import 'server-only';
import { getAuthenticatedContext } from '@/lib/supabase/server';

export async function getPlatformOwnerContext() {
  const context = await getAuthenticatedContext();
  if (!context) return null;
  const { data, error } = await context.supabase.rpc('is_platform_owner');
  return !error && data === true ? context : null;
}
