import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface AppSupabaseConfig {
  configured: boolean;
  supabaseUrl: string | null;
  supabasePublishableKey: string | null;
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export async function loadSupabaseConfig(): Promise<AppSupabaseConfig> {
  try {
    const res = await fetch('/api/config');
    if (res.ok) {
      const data = (await res.json()) as AppSupabaseConfig;
      if (data.configured && data.supabaseUrl && data.supabasePublishableKey) {
        return data;
      }
    }
  } catch {
    // Fall back to Vite env vars if available
  }

  const url = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  const key = (
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (url && key) {
    return {
      configured: true,
      supabaseUrl: url,
      supabasePublishableKey: key,
    };
  }

  return {
    configured: false,
    supabaseUrl: null,
    supabasePublishableKey: null,
  };
}

export function getSupabaseClient(url: string, publishableKey: string): SupabaseClient {
  const compositeKey = `${url}::${publishableKey}`;
  if (cachedClient && cachedKey === compositeKey) {
    return cachedClient;
  }
  cachedClient = createClient(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedKey = compositeKey;
  return cachedClient;
}
