import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

function buildConfigError(): string | null {
  const missing: string[] = [];
  if (!supabaseUrl) missing.push('VITE_SUPABASE_URL');
  if (!supabaseAnonKey) missing.push('VITE_SUPABASE_ANON_KEY');

  if (missing.length === 0) return null;

  return `Faltan variables de entorno de Supabase: ${missing.join(', ')}. Configúralas en .env.local o en las variables de entorno de Vercel/Cloudflare Pages.`;
}

export const SUPABASE_CONFIG_ERROR: string | null = buildConfigError();
export const isSupabaseConfigured = SUPABASE_CONFIG_ERROR === null;

if (SUPABASE_CONFIG_ERROR) {
  console.error(`[APEX Pro] ${SUPABASE_CONFIG_ERROR}`);
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      SUPABASE_CONFIG_ERROR ??
        'El cliente de Supabase no está configurado en este entorno.',
    );
  }
  return supabase;
}
