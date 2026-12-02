export function getSupabasePublicConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )?.trim();

  if (!url || !key || url.includes('your-project') || key.includes('your-supabase')) {
    return null;
  }

  try {
    new URL(url);
    return { url, key };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}

export function getServiceRoleKey(): string | null {
  if (typeof window !== 'undefined') {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY must never be accessed in browser code.');
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key || key.includes('your-supabase')) {
    return null;
  }
  return key;
}

export function getGeminiApiKey(): string | null {
  if (typeof window !== 'undefined') {
    throw new Error('GEMINI_API_KEY must never be accessed in browser code.');
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key.includes('your-gemini')) {
    return null;
  }
  return key;
}

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000';
}
