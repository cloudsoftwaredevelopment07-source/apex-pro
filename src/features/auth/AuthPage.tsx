import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from './AuthProvider';
import {
  consumeReturnTo,
  peekReturnTo,
  sanitizeReturnTo,
  saveReturnTo,
} from './returnTo';
import {
  getPasswordStrength,
  loginSchema,
  registerSchema,
  resetRequestSchema,
} from './schemas';

type AuthMode = 'login' | 'register' | 'reset';

interface LocationState {
  from?: { pathname?: string; search?: string };
}

function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.51 5.51 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.14-4.06 1.14-3.12 0-5.77-2.11-6.71-4.95H1.3v3.09A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29A7.2 7.2 0 0 1 4.92 12c0-.79.14-1.56.37-2.29V6.62H1.3A12 12 0 0 0 0 12c0 1.94.46 3.77 1.3 5.38l3.99-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.62l3.99 3.09c.94-2.84 3.59-4.95 6.71-4.95z"
      />
    </svg>
  );
}

export function AuthPage() {
  const {
    user,
    isLoading,
    isConfigured,
    configError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;
  const fromPath = state?.from?.pathname
    ? sanitizeReturnTo(`${state.from.pathname}${state.from.search ?? ''}`)
    : (peekReturnTo() ?? '/');

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  // Synchronous lock to prevent double OAuth initiation (bad_oauth_state)
  const googleLockRef = useRef(false);

  useEffect(() => {
    document.title = 'Acceso • APEX Pro';
  }, []);

  useEffect(() => {
    if (!isLoading && user) {
      const target = state?.from?.pathname ? fromPath : consumeReturnTo();
      if (state?.from?.pathname) consumeReturnTo();
      navigate(target, { replace: true });
    }
  }, [isLoading, user, navigate, fromPath, state?.from?.pathname]);

  const strength = getPasswordStrength(password);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setFieldErrors({});
    setFormError(null);
    setFormSuccess(null);
    setShowPassword(false);
  }

  async function handleGoogleSignIn() {
    if (googleLockRef.current || isGoogleLoading || !isConfigured) return;
    googleLockRef.current = true;
    setFormError(null);
    setFormSuccess(null);
    setIsGoogleLoading(true);
    saveReturnTo(fromPath);

    const result = await signInWithGoogle();
    if (result.error) {
      setFormError(result.error);
      setIsGoogleLoading(false);
      googleLockRef.current = false;
    }
  }

  function mapZodIssues(issues: readonly { path: PropertyKey[]; message: string }[]) {
    const nextErrors: Record<string, string> = {};
    for (const issue of issues) {
      const key = String(issue.path[0] ?? 'form');
      if (!nextErrors[key]) nextErrors[key] = issue.message;
    }
    return nextErrors;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setFormSuccess(null);

    if (mode === 'login') {
      const parsed = loginSchema.safeParse({ email, password });
      if (!parsed.success) {
        setFieldErrors(mapZodIssues(parsed.error.issues));
        return;
      }

      setIsSubmitting(true);
      const result = await signInWithEmail(parsed.data.email, parsed.data.password);
      setIsSubmitting(false);

      if (result.error) {
        setFormError(result.error);
        return;
      }

      navigate(fromPath, { replace: true });
      return;
    }

    if (mode === 'register') {
      const parsed = registerSchema.safeParse({
        fullName,
        email,
        password,
        confirmPassword,
      });
      if (!parsed.success) {
        setFieldErrors(mapZodIssues(parsed.error.issues));
        return;
      }

      setIsSubmitting(true);
      const result = await signUpWithEmail(
        parsed.data.email,
        parsed.data.password,
        parsed.data.fullName,
      );
      setIsSubmitting(false);

      if (result.error) {
        setFormError(result.error);
        return;
      }

      if (result.requiresEmailConfirmation) {
        setFormSuccess(
          'Cuenta creada. Revisa tu bandeja de entrada para confirmar tu correo electrónico antes de iniciar sesión.',
        );
        setPassword('');
        setConfirmPassword('');
      } else {
        navigate(fromPath, { replace: true });
      }
      return;
    }

    const parsed = resetRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldErrors(mapZodIssues(parsed.error.issues));
      return;
    }

    setIsSubmitting(true);
    const result = await sendPasswordReset(parsed.data.email);
    setIsSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    setFormSuccess(
      'Enviamos un enlace de recuperación a tu correo electrónico. Revisa también la carpeta de spam.',
    );
  }

  const strengthColors = [
    'bg-border-subtle',
    'bg-red-500',
    'bg-amber-500',
    'bg-emerald-400',
    'bg-apex-500',
  ];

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
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver al inicio
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-border-subtle bg-surface-elevated p-6 shadow-2xl shadow-black/40 sm:p-8">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary">
              {mode === 'login' && 'Inicia sesión en APEX Pro'}
              {mode === 'register' && 'Crea tu cuenta'}
              {mode === 'reset' && 'Recupera tu contraseña'}
            </h1>
            <p className="mt-1.5 text-sm text-text-secondary">
              {mode === 'login' &&
                'Accede a tu perfil, compras con Pago Protegido y mensajes en tiempo real.'}
              {mode === 'register' &&
                'Únete al marketplace profesional con identidad verificable y seguridad de nivel servidor.'}
              {mode === 'reset' &&
                'Ingresa el correo asociado a tu cuenta y te enviaremos un enlace seguro.'}
            </p>
          </div>

          {!isConfigured && configError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>{configError}</span>
            </div>
          )}

          {mode !== 'reset' && (
            <>
              <button
                id="auth-google-btn"
                type="button"
                disabled={isGoogleLoading || isSubmitting || !isConfigured}
                onClick={() => void handleGoogleSignIn()}
                className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-border-strong bg-surface-muted px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isGoogleLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin text-apex-400" aria-hidden="true" />
                ) : (
                  <GoogleMark />
                )}
                <span>
                  {isGoogleLoading ? 'Redirigiendo a Google...' : 'Continuar con Google'}
                </span>
              </button>

              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-border-subtle" />
                <span className="text-xs font-medium uppercase tracking-wider text-text-muted">
                  o con correo
                </span>
                <div className="h-px flex-1 bg-border-subtle" />
              </div>

              <div
                role="tablist"
                aria-label="Modo de acceso"
                className="mb-5 grid grid-cols-2 rounded-xl bg-surface-base p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                    mode === 'login'
                      ? 'bg-surface-muted text-text-primary shadow-sm'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => switchMode('register')}
                  className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                    mode === 'register'
                      ? 'bg-surface-muted text-text-primary shadow-sm'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Crear cuenta
                </button>
              </div>
            </>
          )}

          {formError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {formSuccess && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-apex-500/40 bg-apex-500/10 p-3.5 text-sm text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-apex-400" aria-hidden="true" />
              <span>{formSuccess}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-full-name"
                  className="mb-1.5 block text-sm font-medium text-text-secondary"
                >
                  Nombre completo <span className="text-text-muted">(opcional)</span>
                </label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-full-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Tu nombre"
                    className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
                  />
                </div>
                {fieldErrors.fullName && (
                  <p className="mt-1.5 text-xs text-red-400">{fieldErrors.fullName}</p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-sm font-medium text-text-secondary"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@correo.com"
                  className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-1.5 text-xs text-red-400">{fieldErrors.email}</p>
              )}
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-medium text-text-secondary"
                  >
                    Contraseña
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-apex-400 hover:underline"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : '••••••••'}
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

                {mode === 'register' && password.length > 0 && (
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
                      <span className="font-semibold text-text-primary">{strength.label}</span>
                    </p>
                  </div>
                )}
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="mb-1.5 block text-sm font-medium text-text-secondary"
                >
                  Confirmar contraseña
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite tu contraseña"
                    className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
                  />
                </div>
                {fieldErrors.confirmPassword && (
                  <p className="mt-1.5 text-xs text-red-400">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            )}

            <button
              id="auth-submit-btn"
              type="submit"
              disabled={isSubmitting || isGoogleLoading || !isConfigured}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {mode === 'login' && 'Iniciar sesión'}
                {mode === 'register' && 'Crear cuenta'}
                {mode === 'reset' && 'Enviar enlace de recuperación'}
              </span>
            </button>
          </form>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mt-4 w-full text-center text-sm font-medium text-text-secondary hover:text-text-primary"
            >
              Volver a iniciar sesión
            </button>
          )}

          <div className="mt-6 flex items-center justify-center gap-2 border-t border-border-subtle pt-5 text-xs text-text-muted">
            <ShieldCheck className="h-4 w-4 shrink-0 text-apex-400" aria-hidden="true" />
            <span>
              Al continuar aceptas los{' '}
              <Link to="/terminos" className="text-text-secondary underline hover:text-apex-400">
                Términos
              </Link>{' '}
              y la{' '}
              <Link
                to="/privacidad"
                className="text-text-secondary underline hover:text-apex-400"
              >
                Privacidad
              </Link>
              .
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
