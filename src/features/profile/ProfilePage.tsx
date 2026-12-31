import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AtSign,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Save,
  Shield,
  Star,
  User as UserIcon,
} from 'lucide-react';
import type { VerifiedFlags } from '../../lib/database.types';
import { formatUsernameHandle, isSafeUrl } from '../../lib/sanitize';
import { useAuth } from '../auth/AuthProvider';
import { useUserReceivedReviewsQuery } from '../reviews/queries';
import { ReviewsList } from '../reviews/ReviewsList';
import { getRoleBadgeInfo, useUpdateProfileMutation } from './queries';
import { profileUpdateSchema } from './schemas';
import { MyProductsSection } from './MyProductsSection';

interface VerificationBadge {
  key: keyof VerifiedFlags;
  label: string;
  icon: typeof BadgeCheck;
}

const VERIFICATION_BADGES: readonly VerificationBadge[] = [
  { key: 'email', label: 'Correo verificado', icon: Mail },
  { key: 'phone', label: 'Teléfono verificado', icon: Phone },
  { key: 'identity', label: 'Identidad verificada', icon: BadgeCheck },
];

export function ProfilePage() {
  const { user, profile, role, isLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const updateMutation = useUpdateProfileMutation(user?.id);
  const receivedReviewsQuery = useUserReceivedReviewsQuery(profile?.id);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    document.title = 'Mi perfil • APEX Pro';
  }, []);

  useEffect(() => {
    if (profile) {
      setUsername(profile.username ?? '');
      setFullName(profile.full_name ?? '');
      setBio(profile.bio ?? '');
      setCity(profile.city ?? '');
    }
  }, [profile]);

  const roleBadge = getRoleBadgeInfo(role);

  const normalizedUsername = username.trim().toLowerCase();
  const hasChanges = profile
    ? normalizedUsername !== profile.username ||
      fullName.trim() !== (profile.full_name ?? '') ||
      bio.trim() !== (profile.bio ?? '') ||
      city.trim() !== (profile.city ?? '')
    : false;

  const avatarSrc = isSafeUrl(profile?.avatar_url) ? profile?.avatar_url : null;
  const initials = (
    profile?.full_name?.trim().charAt(0) ||
    profile?.username?.trim().charAt(0) ||
    user?.email?.charAt(0) ||
    'U'
  ).toUpperCase();

  const handleLabel = formatUsernameHandle(profile?.username);

  const activeBadges = VERIFICATION_BADGES.filter(
    (badge) => profile?.verified_flags?.[badge.key] === true,
  );

  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldErrors({});
    setSaveSuccess(false);
    updateMutation.reset();

    const parsed = profileUpdateSchema.safeParse({
      username,
      full_name: fullName,
      bio,
      city,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    try {
      await updateMutation.mutateAsync(parsed.data);
      setSaveSuccess(true);
    } catch {
      // Error displayed via updateMutation.error
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate('/', { replace: true });
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-text-secondary">
        <Loader2 className="h-6 w-6 animate-spin text-apex-500" aria-hidden="true" />
        <p className="text-sm font-medium">Cargando tu perfil...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-2xl rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 text-sm text-amber-100"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="font-display text-base font-bold text-text-primary">
              Perfil no encontrado
            </h1>
            <p className="text-amber-100/90">
              Verifica que la migración{' '}
              <code className="font-mono text-xs">
                supabase/migrations/0001_auth_roles_profiles.sql
              </code>{' '}
              esté aplicada en tu proyecto de Supabase y que tu cuenta haya sido creada
              después del trigger <code className="font-mono text-xs">on_auth_user_created</code>.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const ratingCount = Number(profile.rating_count ?? 0);
  const ratingAvg = Number(profile.rating_avg ?? 0);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Mi perfil
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Administra tu información pública. Tu rol y verificaciones se controlan de
            forma segura en el servidor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Link
            to={`/u/${encodeURIComponent(profile.username)}`}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-apex-500/40 bg-apex-500/10 px-3.5 text-xs font-semibold text-apex-400 transition-colors hover:bg-apex-500/20"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Ver perfil público
          </Link>

          <button
            id="profile-signout-btn"
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-4 text-xs font-semibold text-text-primary transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-200"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Cerrar sesión
          </button>
        </div>
      </div>

      {/* Identity Card */}
      <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={profile.full_name || 'Avatar de usuario'}
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-2xl border border-border-strong object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-apex-500/35 bg-apex-500/15 font-display text-2xl font-bold text-apex-400">
                {initials}
              </div>
            )}

            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold text-text-primary">
                {profile.full_name || 'Sin nombre configurado'}
              </h2>
              <p className="mt-0.5 text-sm text-text-secondary">
                {handleLabel || 'Aún no has elegido un @usuario'}
              </p>
              <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                {ratingCount > 0 ? (
                  <>
                    <span className="tabular-nums">{ratingAvg.toFixed(1)}</span>
                    <span className="font-normal text-text-muted">
                      ({ratingCount} {ratingCount === 1 ? 'reseña verificada' : 'reseñas verificadas'})
                    </span>
                  </>
                ) : (
                  <span className="font-normal text-text-muted">Sin calificaciones aún</span>
                )}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1 text-xs font-semibold sm:self-center ${roleBadge.className}`}
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            Rol: {roleBadge.label}
          </span>
        </div>

        {/* verified_flags badges */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {activeBadges.length > 0 ? (
            activeBadges.map(({ key, label, icon: Icon }) => (
              <span
                key={key}
                className="inline-flex items-center gap-1.5 rounded-full border border-apex-500/35 bg-apex-500/10 px-2.5 py-1 text-xs font-medium text-apex-400"
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </span>
            ))
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-base px-2.5 py-1 text-xs font-medium text-text-muted">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Sin insignias de verificación aún
            </span>
          )}
        </div>

        <dl className="mt-5 grid gap-3 border-t border-border-subtle pt-4 text-xs text-text-secondary sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-text-muted" aria-hidden="true" />
            <dt className="sr-only">Correo electrónico</dt>
            <dd className="truncate">{user?.email ?? '—'}</dd>
          </div>
          {memberSince && (
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-text-muted" aria-hidden="true" />
              <dt className="sr-only">Miembro desde</dt>
              <dd>Miembro desde {memberSince}</dd>
            </div>
          )}
        </dl>
      </section>

      {/* Edit Form */}
      <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
        <div className="mb-5">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            Editar información pública
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            Puedes actualizar únicamente tu usuario, nombre completo, biografía y ciudad
            (protegido por Column-Level Security en PostgreSQL).
          </p>
        </div>

        {updateMutation.isError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <span>{updateMutation.error.message}</span>
          </div>
        )}

        {saveSuccess && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-apex-500/40 bg-apex-500/10 p-3.5 text-sm text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-apex-400" aria-hidden="true" />
            <span>Cambios guardados correctamente.</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-username"
                className="mb-1.5 block text-sm font-medium text-text-secondary"
              >
                Nombre de usuario
              </label>
              <div className="relative">
                <AtSign
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  id="profile-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setSaveSuccess(false);
                  }}
                  placeholder="tu_usuario"
                  maxLength={32}
                  className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
                />
              </div>
              {fieldErrors.username ? (
                <p className="mt-1.5 text-xs text-red-400">{fieldErrors.username}</p>
              ) : (
                <p className="mt-1.5 text-xs text-text-muted">
                  3–32 caracteres: minúsculas, números y guion bajo.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-full-name"
                className="mb-1.5 block text-sm font-medium text-text-secondary"
              >
                Nombre completo
              </label>
              <div className="relative">
                <UserIcon
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  id="profile-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setSaveSuccess(false);
                  }}
                  placeholder="Tu nombre visible"
                  maxLength={100}
                  className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
                />
              </div>
              {fieldErrors.full_name && (
                <p className="mt-1.5 text-xs text-red-400">{fieldErrors.full_name}</p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-city"
              className="mb-1.5 block text-sm font-medium text-text-secondary"
            >
              Ciudad
            </label>
            <div className="relative">
              <MapPin
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                id="profile-city"
                type="text"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setSaveSuccess(false);
                }}
                placeholder="Ej. Managua, León, Granada"
                maxLength={80}
                className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
              />
            </div>
            {fieldErrors.city && (
              <p className="mt-1.5 text-xs text-red-400">{fieldErrors.city}</p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="profile-bio"
                className="block text-sm font-medium text-text-secondary"
              >
                Biografía
              </label>
              <span className="text-xs tabular-nums text-text-muted">{bio.length}/500</span>
            </div>
            <textarea
              id="profile-bio"
              rows={4}
              value={bio}
              onChange={(e) => {
                setBio(e.target.value);
                setSaveSuccess(false);
              }}
              placeholder="Cuéntale a la comunidad qué productos vendes o qué buscas..."
              maxLength={500}
              className="w-full rounded-xl border border-border-subtle bg-surface-base px-4 py-3 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
            />
            {fieldErrors.bio && (
              <p className="mt-1.5 text-xs text-red-400">{fieldErrors.bio}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border-subtle pt-4">
            <button
              id="profile-save-btn"
              type="submit"
              disabled={updateMutation.isPending || !hasChanges}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updateMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Guardar cambios</span>
            </button>
          </div>
        </form>
      </section>

      <MyProductsSection userId={profile.id} />

      {/* Verified Reviews Received */}
      <section
        aria-labelledby="profile-reviews-heading"
        className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="profile-reviews-heading"
              className="font-display text-lg font-semibold text-text-primary"
            >
              Reseñas verificadas recibidas ({receivedReviewsQuery.data?.length ?? 0})
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Calificaciones públicas emitidas únicamente tras órdenes completadas y liberadas.
            </p>
          </div>
          {ratingCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
              {ratingAvg.toFixed(1)} / 5
            </span>
          )}
        </div>

        <ReviewsList
          reviews={receivedReviewsQuery.data ?? []}
          isLoading={receivedReviewsQuery.isLoading}
          isError={receivedReviewsQuery.isError}
          errorMessage={
            receivedReviewsQuery.error instanceof Error
              ? receivedReviewsQuery.error.message
              : undefined
          }
          emptyMessage="Aún no has recibido reseñas verificadas de compras o ventas finalizadas."
        />
      </section>
    </div>
  );
}
