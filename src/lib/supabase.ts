import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

function parseHttpsUrl(value: string): URL | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const parsedUrl = parseHttpsUrl(rawUrl);

export interface SupabaseConfigStatus {
  hasUrl: boolean;
  isValidUrl: boolean;
  hasAnonKey: boolean;
  isConfigured: boolean;
  errorMessage: string | null;
}

function evaluateConfig(): SupabaseConfigStatus {
  const hasUrl = rawUrl.length > 0;
  const isValidUrl = parsedUrl !== null;
  const hasAnonKey = rawAnonKey.length > 0;

  const missing: string[] = [];
  if (!hasUrl) missing.push('VITE_SUPABASE_URL');
  if (!hasAnonKey) missing.push('VITE_SUPABASE_ANON_KEY');

  let errorMessage: string | null = null;
  if (missing.length > 0) {
    errorMessage = `Faltan variables de entorno requeridas: ${missing.join(', ')}.`;
  } else if (!isValidUrl) {
    errorMessage = 'VITE_SUPABASE_URL no tiene un formato de URL válido (https://...).';
  }

  return {
    hasUrl,
    isValidUrl,
    hasAnonKey,
    isConfigured: errorMessage === null,
    errorMessage,
  };
}

export const supabaseConfigStatus: SupabaseConfigStatus = evaluateConfig();

export const supabase: SupabaseClient<Database> | null = supabaseConfigStatus.isConfigured
  ? createClient<Database>(rawUrl, rawAnonKey, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export function getSupabaseClient(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(
      supabaseConfigStatus.errorMessage ??
        'Supabase no está configurado correctamente en este entorno.',
    );
  }
  return supabase;
}

export function getSupabaseRpcKeepaliveConfig(): {
  rpcBaseUrl: string;
  anonKey: string;
} | null {
  if (!supabaseConfigStatus.isConfigured || !parsedUrl) {
    return null;
  }
  return {
    rpcBaseUrl: `${parsedUrl.origin}/rest/v1/rpc`,
    anonKey: rawAnonKey,
  };
}

export interface SupabaseHealthResult {
  connected: boolean;
  statusCode: number | null;
  latencyMs: number | null;
  message: string;
}

export async function checkSupabaseConnection(
  signal?: AbortSignal,
): Promise<SupabaseHealthResult> {
  if (!supabaseConfigStatus.isConfigured || !parsedUrl) {
    return {
      connected: false,
      statusCode: null,
      latencyMs: null,
      message:
        supabaseConfigStatus.errorMessage ??
        'Configura las variables de entorno para probar la conexión.',
    };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);
  const handleExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', handleExternalAbort, { once: true });

  const start = performance.now();
  try {
    const healthEndpoint = `${parsedUrl.origin}/auth/v1/health`;
    const response = await fetch(healthEndpoint, {
      method: 'GET',
      headers: {
        apikey: rawAnonKey,
      },
      signal: controller.signal,
    });

    const latencyMs = Math.round(performance.now() - start);

    if (response.ok) {
      return {
        connected: true,
        statusCode: response.status,
        latencyMs,
        message: `Servicio Auth de Supabase operativo (HTTP ${response.status}).`,
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        connected: false,
        statusCode: response.status,
        latencyMs,
        message: `Supabase respondió HTTP ${response.status}. Verifica que VITE_SUPABASE_ANON_KEY corresponda al proyecto.`,
      };
    }

    return {
      connected: false,
      statusCode: response.status,
      latencyMs,
      message: `Respuesta inesperada del servidor Supabase (HTTP ${response.status}).`,
    };
  } catch (err: unknown) {
    const latencyMs = Math.round(performance.now() - start);
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        connected: false,
        statusCode: null,
        latencyMs,
        message: 'Tiempo de espera agotado al conectar con Supabase.',
      };
    }
    return {
      connected: false,
      statusCode: null,
      latencyMs,
      message: 'No se pudo establecer conexión de red con Supabase.',
    };
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', handleExternalAbort);
  }
}
