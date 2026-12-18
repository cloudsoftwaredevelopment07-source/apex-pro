import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { SUPABASE_CONFIG_ERROR, supabase } from '../../lib/supabase';

function extractCallbackError(): string | null {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));

  const errorDescription =
    searchParams.get('error_description') || hashParams.get('error_description');
  const errorCode = searchParams.get('error') || hashParams.get('error');

  if (errorDescription) return errorDescription;
  if (errorCode) return `Error de autenticación (${errorCode}).`;
  return null;
}

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    document.title = 'Completando acceso • APEX Pro';

    if (!supabase) {
      setErrorMessage(
        SUPABASE_CONFIG_ERROR ?? 'Supabase no está configurado en este entorno.',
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
      if (!isMounted || handledRef.current) return;
      handledRef.current = true;
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['user-role'] });
      navigate('/', { replace: true });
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
        if (code && !handledRef.current) {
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
          if (isMounted && !handledRef.current) {
            setErrorMessage(
              'No se pudo validar tu sesión de regreso. Intenta iniciar sesión nuevamente.',
            );
          }
        }, 4500);
      } catch (err: unknown) {
        if (!isMounted || handledRef.current) return;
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
            <p className="text-sm text-text-secondary">{errorMessage}</p>
            <Link
              to="/auth"
              replace
              className="mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
            >
              Volver a iniciar sesión
            </Link>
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
