import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import {
  SUPABASE_CONFIG_ERROR,
  getSupabaseClient,
  isSupabaseConfigured,
  supabase,
} from '../../lib/supabase';

interface AuthActionResult {
  error: string | null;
  requiresEmailConfirmation?: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  isConfigured: boolean;
  configError: string | null;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName?: string,
  ) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapAuthError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (normalized.includes('email not confirmed')) {
    return 'Debes confirmar tu correo electrónico antes de iniciar sesión.';
  }
  if (normalized.includes('user already registered')) {
    return 'Este correo ya está registrado. Intenta iniciar sesión.';
  }
  if (normalized.includes('rate limit')) {
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
  }
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          console.error('[APEX Pro] Error obteniendo sesión:', error.message);
        }
        setSession(data.session ?? null);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        console.error('[APEX Pro] Error inesperado obteniendo sesión:', err);
        setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setIsLoading(false);

      if (event === 'SIGNED_OUT') {
        queryClient.clear();
      } else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        void queryClient.invalidateQueries({ queryKey: ['profile'] });
        void queryClient.invalidateQueries({ queryKey: ['user-role'] });
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    try {
      const client = getSupabaseClient();
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + '/auth/callback',
        },
      });
      if (error) return { error: mapAuthError(error.message) };
      return { error: null };
    } catch (err: unknown) {
      return {
        error: err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.',
      };
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      try {
        const client = getSupabaseClient();
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) return { error: mapAuthError(error.message) };
        return { error: null };
      } catch (err: unknown) {
        return {
          error: err instanceof Error ? err.message : 'Error al iniciar sesión.',
        };
      }
    },
    [],
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      fullName?: string,
    ): Promise<AuthActionResult> => {
      try {
        const client = getSupabaseClient();
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + '/auth/callback',
            data: fullName ? { full_name: fullName.trim() } : undefined,
          },
        });
        if (error) return { error: mapAuthError(error.message) };
        return {
          error: null,
          requiresEmailConfirmation: !data.session,
        };
      } catch (err: unknown) {
        return {
          error: err instanceof Error ? err.message : 'Error al crear la cuenta.',
        };
      }
    },
    [],
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      try {
        const client = getSupabaseClient();
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + '/auth/callback',
        });
        if (error) return { error: mapAuthError(error.message) };
        return { error: null };
      } catch (err: unknown) {
        return {
          error:
            err instanceof Error
              ? err.message
              : 'No se pudo enviar el enlace de recuperación.',
        };
      }
    },
    [],
  );

  const signOut = useCallback(async (): Promise<void> => {
    if (!supabase) return;
    await supabase.auth.signOut();
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isLoading,
      isConfigured: isSupabaseConfigured,
      configError: SUPABASE_CONFIG_ERROR,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      signOut,
    }),
    [
      session,
      isLoading,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider.');
  }
  return ctx;
}
