import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase, supabaseConfigStatus } from '../../lib/supabase';
import { consumeReturnTo } from './returnTo';

function extractCallbackError(): string | null {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

  const errorDescription =
    searchParams.get('error_description') || hashParams.get('error_description');
  const errorCode = searchParams.get('error') || hashParams.get('error');

  if (errorDescription) return errorDescription;
  if (errorCode === 'bad_oauth_state') {
    return 'La sesión de verificación con Google expiró o se inició más de una vez. Intenta nuevamente.';
  }
  if (errorCode) return `Error de autenticación (${errorCode}).`;
  return null;
}

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Guard PKCE code exchange against React 19 StrictMode double invocation
  const exchangeAttemptedRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    document.title = 'Verificando acceso • APEX Pro';

    if (!supabase) {
      setErrorMessage(
        supabaseConfigStatus.errorMessage ??
          'Supabase no está configurado en este entorno.',
      );
      return;
    }

    const client = supabase;
    const urlError = extractCallbackError();
    if (urlError) {
      setErrorMessage(urlError);
      return;
    }

    let isMounted = true;
    let fallbackTimer: number | undefined;

    const finishSuccess = () => {
      if (!isMounted || completedRef.current) return;
      completedRef.current = true;
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['user-role'] });
      const target = consumeReturnTo();
      navigate(target, { replace: true });
    };

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession) {
        finishSuccess();
      }
    });

    async function processCallback() {
      try {
        // First check if detectSessionInUrl already resolved the session
        const { data: initialData, error: initialError } =
          await client.auth.getSession();

        if (initialError) {
          throw initialError;
        }

        if (initialData.session) {
          finishSuccess();
          return;
        }

        const code = new URLSearchParams(window.location.search).get('code');
        if (code && !exchangeAttemptedRef.current && !completedRef.current) {
          exchangeAttemptedRef.current = true;
          const { data: exchangeData, error: exchangeError } =
            await client.auth.exchangeCodeForSession(code);

          if (exchangeError) {
            const { data: retryData } = await client.auth.getSession();
            if (retryData.session) {
              finishSuccess();
              return;
            }
            throw exchangeError;
          }

          if (exchangeData.session) {
            finishSuccess();
            return;
          }
        }

        fallbackTimer = window.setTimeout(() => {
          if (isMounted && !completedRef.current) {
            setErrorMessage(
              'No pudimos confirmar tu sesión de regreso. Intenta iniciar sesión nuevamente.',
            );
          }
        }, 5000);
      } catch (err: unknown) {
        if (!isMounted || completedRef.current) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Ocurrió un error al completar el inicio de sesión.',
        );
      }
    }

    void processCallback();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [navigate, queryClient]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-base px-4 text-text-primary">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-elevated p-8 text-center shadow-2xl shadow-black/40">
        {errorMessage ? (
          <div className="space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-400">
              <AlertCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-bold">
              No pudimos completar el acceso
            </h1>
            <p className="text-sm leading-relaxed text-text-secondary">{errorMessage}</p>
            <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
              <Link
                to="/auth"
                replace
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Reintentar acceso
              </Link>
              <Link
                to="/"
                replace
                className="inline-flex h-11 items-center justify-center rounded-xl border border-border-strong bg-surface-muted px-5 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover"
              >
                Ir al inicio
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-apex-500/15 text-apex-400">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-bold">
              Verificando tu cuenta...
            </h1>
            <p className="text-sm text-text-secondary">
              Estamos preparando tu sesión segura en APEX Pro.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
