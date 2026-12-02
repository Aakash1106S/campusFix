import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database.types';
import type { UserProfile } from '@/types/app.types';
import { getSupabasePublicConfig } from '@/lib/env';

export async function createClient(): Promise<SupabaseClient<Database> | null> {
  const config = getSupabasePublicConfig();
  if (!config) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(config.url, config.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[]
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot set cookies during render; middleware handles session refresh.
        }
      },
    },
  }) as unknown as SupabaseClient<Database>;
}

export interface AuthSessionContext {
  supabase: SupabaseClient<Database>;
  userId: string;
  email: string;
  profile: UserProfile;
}

function hasVerifiedEmail(user: { email_confirmed_at?: string | null }): boolean {
  return typeof user.email_confirmed_at === 'string' && user.email_confirmed_at.length > 0;
}

export async function getAuthenticatedContext(): Promise<AuthSessionContext | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !hasVerifiedEmail(user)) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (profileError || !profile || !profile.is_active) {
    return null;
  }

  return {
    supabase,
    userId: user.id,
    email: user.email ?? profile.email,
    profile: profile as UserProfile,
  };
}
