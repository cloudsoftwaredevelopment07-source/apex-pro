import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
} from 'lucide-react';
import { supabase, supabaseConfigStatus } from '../../lib/supabase';
import { useAuth } from './AuthProvider';
import { getPasswordStrength, newPasswordSchema } from './schemas';

function extractUrlError(): string | null {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return (
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error')
  );
}

export function ResetPasswordPage() {
  const { updatePassword } = useAuth();
  const [status, setStatus] = useState<'checking' | 'ready' | 'invalid' | 'success'>(
    'checking',
  );
  const [statusError, setStatusError] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const exchangeAttemptedRef = useRef(false);

  useEffect(() => {
    document.title = 'Nueva contraseña • APEX Pro';

    if (!supabase) {
      setStatus('invalid');
      setStatusError(
        supabaseConfigStatus.errorMessage ??
          'Supabase no está configurado en este entorno.',
      );
      return;
    }

    const client = supabase;
    const urlError = extractUrlError();
    if (urlError) {
      setStatus('invalid');
      setStatusError(urlError);
      return;
    }

    let isMounted = true;
    let fallbackTimer: number | undefined;

    const markReady = () => {
      if (!isMounted) return;
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      setStatus('ready');
    };

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY' || nextSession) {
        markReady();
      }
    });

    async function verifyRecoveryLink() {
      try {
        const { data } = await client.auth.getSession();
        if (data.session) {
          markReady();
          return;
        }

        const code = new URLSearchParams(window.location.search).get('code');
        if (code && !exchangeAttemptedRef.current) {
          exchangeAttemptedRef.current = true;
          const { data: exchangeData, error } =
            await client.auth.exchangeCodeForSession(code);
          if (error) {
            const { data: retryData } = await client.auth.getSession();
            if (retryData.session) {
              markReady();
              return;
            }
            if (isMounted) {
              setStatus('invalid');
              setStatusError(error.message);
            }
            return;
          }
          if (exchangeData.session) {
            markReady();
            return;
          }
        }

        fallbackTimer = window.setTimeout(() => {
          if (isMounted) {
            setStatus((current) => {
              if (current === 'checking') {
                setStatusError(
                  'El enlace de recuperación es inválido o ha expirado. Solicita uno nuevo desde la pantalla de acceso.',
                );
                return 'invalid';
              }
              return current;
            });
          }
        }, 4000);
      } catch (err: unknown) {
        if (!isMounted) return;
        setStatus('invalid');
        setStatusError(
          err instanceof Error
            ? err.message
            : 'No se pudo verificar el enlace de recuperación.',
        );
      }
    }

    void verifyRecoveryLink();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
    };
  }, []);

  const strength = getPasswordStrength(password);
  const strengthColors = [
    'bg-border-subtle',
    'bg-red-500',
    'bg-amber-500',
    'bg-emerald-400',
    'bg-apex-500',
  ];

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const parsed = newPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    const result = await updatePassword(parsed.data.password);
    setIsSubmitting(false);

    if (result.error) {
      setSubmitError(result.error);
      return;
    }

    setStatus('success');
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface-base text-text-primary">
      <header className="border-b border-border-subtle bg-surface-elevated/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-text-primary">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-apex-500 font-display text-lg font-extrabold text-surface-base">
              A
            </span>
            <span className="font-display text-lg font-bold tracking-tight">
              APEX <span className="text-apex-400">Pro</span>
            </span>
          </Link>
          <Link
            to="/auth"
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a acceso
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-border-subtle bg-surface-elevated p-6 shadow-2xl shadow-black/40 sm:p-8">
          {status === 'checking' && (
            <div className="space-y-3 py-6 text-center">
              <Loader2
                className="mx-auto h-7 w-7 animate-spin text-apex-400"
                aria-hidden="true"
              />
              <h1 className="font-display text-lg font-bold">Validando enlace seguro...</h1>
              <p className="text-sm text-text-secondary">
                Espera un momento mientras verificamos tu solicitud.
              </p>
            </div>
          )}

          {status === 'invalid' && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-400">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="font-display text-xl font-bold">Enlace no válido</h1>
              <p className="text-sm leading-relaxed text-text-secondary">
                {statusError ?? 'El enlace ha expirado o ya fue utilizado.'}
              </p>
              <Link
                to="/auth"
                className="mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
              >
                Solicitar nuevo enlace
              </Link>
            </div>
          )}

          {status === 'success' && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-apex-500/15 text-apex-400">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="font-display text-xl font-bold">Contraseña actualizada</h1>
              <p className="text-sm text-text-secondary">
                Tu nueva contraseña quedó guardada de forma segura.
              </p>
              <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
                <Link
                  to="/perfil"
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
                >
                  Ir a mi perfil
                </Link>
                <Link
                  to="/"
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-border-strong bg-surface-muted px-5 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover"
                >
                  Ir al inicio
                </Link>
              </div>
            </div>
          )}

          {status === 'ready' && (
            <>
              <div className="mb-6">
                <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary">
                  Define tu nueva contraseña
                </h1>
                <p className="mt-1.5 text-sm text-text-secondary">
                  Usa al menos 8 caracteres, incluyendo una letra mayúscula y un número.
                </p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                    aria-hidden="true"
                  />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-password"
                    className="mb-1.5 block text-sm font-medium text-text-secondary"
                  >
                    Nueva contraseña
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="reset-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-11 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-text-muted hover:text-text-primary"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1.5 text-xs text-red-400">{fieldErrors.password}</p>
                  )}

                  {password.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1.5 rounded-full transition-colors ${
                              strength.score >= step
                                ? strengthColors[strength.score]
                                : 'bg-border-subtle'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-xs text-text-secondary">
                        Seguridad:{' '}
                        <span className="font-semibold text-text-primary">
                          {strength.label}
                        </span>
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="mb-1.5 block text-sm font-medium text-text-secondary"
                  >
                    Confirmar nueva contraseña
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="reset-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite tu nueva contraseña"
                      className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
                    />
                  </div>
                  {fieldErrors.confirmPassword && (
                    <p className="mt-1.5 text-xs text-red-400">
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>

                <button
                  id="reset-submit-btn"
                  type="submit"
                  disabled={isSubmitting}
                  className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>Guardar nueva contraseña</span>
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
