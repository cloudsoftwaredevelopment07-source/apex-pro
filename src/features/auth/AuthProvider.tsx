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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppRole, ProfileRow, UserRoleRow } from '../../lib/database.types';
import {
  getSupabaseClient,
  supabase,
  supabaseConfigStatus,
} from '../../lib/supabase';

export const PROFILE_SELECT_COLUMNS =
  'id, username, full_name, avatar_url, bio, city, verified_flags, rating_avg, rating_count, is_suspended, created_at, updated_at';

export const USER_ROLE_SELECT_COLUMNS = 'user_id, role, created_at';

interface AuthActionResult {
  error: string | null;
  requiresEmailConfirmation?: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  role: AppRole | null;
  isLoading: boolean;
  isConfigured: boolean;
  configError: string | null;
  refreshProfile: () => Promise<void>;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName?: string,
  ) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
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
  if (normalized.includes('same password') || normalized.includes('different from the old')) {
    return 'La nueva contraseña debe ser diferente a la actual.';
  }
  if (normalized.includes('rate limit')) {
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
  }
  if (normalized.includes('bad_oauth_state')) {
    return 'El estado de autenticación expiró. Intenta continuar con Google nuevamente.';
  }
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [authInitialized, setAuthInitialized] = useState<boolean>(
    !supabaseConfigStatus.isConfigured,
  );

  useEffect(() => {
    if (!supabase) {
      setAuthInitialized(true);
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
        setAuthInitialized(true);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        console.error('[APEX Pro] Error inesperado obteniendo sesión:', err);
        setAuthInitialized(true);
      });

    // Keep callback synchronous (no awaited Supabase queries inside) to avoid GoTrue lock deadlocks
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      setAuthInitialized(true);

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

  const user = session?.user ?? null;
  const userId = user?.id;

  const profileQuery = useQuery<ProfileRow | null>({
    queryKey: ['profile', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 60_000,
    queryFn: async () => {
      if (!userId) return null;
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('profiles')
        .select(PROFILE_SELECT_COLUMNS)
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }
      return data;
    },
  });

  const roleQuery = useQuery<UserRoleRow | null>({
    queryKey: ['user-role', userId],
    enabled: Boolean(userId) && supabaseConfigStatus.isConfigured,
    staleTime: 60_000,
    queryFn: async () => {
      if (!userId) return null;
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('user_roles')
        .select(USER_ROLE_SELECT_COLUMNS)
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }
      return data;
    },
  });

  const refreshProfile = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['profile', userId] }),
      queryClient.invalidateQueries({ queryKey: ['user-role', userId] }),
    ]);
  }, [queryClient, userId]);

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    try {
      const client = getSupabaseClient();
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) return { error: mapAuthError(error.message) };
      return { error: null };
    } catch (err: unknown) {
      return {
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo iniciar sesión con Google.',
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
          error:
            err instanceof Error ? err.message : 'Error al iniciar sesión.',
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
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: fullName?.trim() ? { full_name: fullName.trim() } : undefined,
          },
        });
        if (error) return { error: mapAuthError(error.message) };
        return {
          error: null,
          requiresEmailConfirmation: !data.session,
        };
      } catch (err: unknown) {
        return {
          error:
            err instanceof Error ? err.message : 'Error al crear la cuenta.',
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
          redirectTo: `${window.location.origin}/auth/reset`,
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

  const updatePassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      try {
        const client = getSupabaseClient();
        const { error } = await client.auth.updateUser({ password: newPassword });
        if (error) return { error: mapAuthError(error.message) };
        return { error: null };
      } catch (err: unknown) {
        return {
          error:
            err instanceof Error
              ? err.message
              : 'No se pudo actualizar la contraseña.',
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

  const isLoading =
    !authInitialized ||
    (Boolean(userId) && (profileQuery.isPending || roleQuery.isPending));

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile: userId ? (profileQuery.data ?? null) : null,
      role: userId ? (roleQuery.data?.role ?? null) : null,
      isLoading,
      isConfigured: supabaseConfigStatus.isConfigured,
      configError: supabaseConfigStatus.errorMessage,
      refreshProfile,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      updatePassword,
      signOut,
    }),
    [
      session,
      user,
      userId,
      profileQuery.data,
      roleQuery.data,
      isLoading,
      refreshProfile,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      updatePassword,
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
