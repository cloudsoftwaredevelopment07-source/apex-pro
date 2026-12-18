import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AtSign,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  Save,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { isSafeUrl } from '../../lib/sanitize';
import {
  getRoleDisplay,
  useProfileQuery,
  useUpdateProfileMutation,
  useUserRoleQuery,
} from './queries';
import { profileUpdateSchema } from './schemas';

export function ProfilePage() {
  const { user } = useAuth();
  const profileQuery = useProfileQuery(user?.id);
  const roleQuery = useUserRoleQuery(user?.id);
  const updateMutation = useUpdateProfileMutation(user?.id);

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
    if (profileQuery.data) {
      setUsername(profileQuery.data.username ?? '');
      setFullName(profileQuery.data.full_name ?? '');
      setBio(profileQuery.data.bio ?? '');
      setCity(profileQuery.data.city ?? '');
    }
  }, [profileQuery.data]);

  const profile = profileQuery.data;
  const roleRecord = roleQuery.data;
  const roleInfo = getRoleDisplay(roleRecord?.role);

  const hasChanges = profile
    ? (username.trim().toLowerCase() || null) !== (profile.username ?? null) ||
      fullName.trim() !== (profile.full_name ?? '') ||
      bio.trim() !== (profile.bio ?? '') ||
      city.trim() !== (profile.city ?? '')
    : false;

  const avatarSrc = isSafeUrl(profile?.avatar_url) ? profile?.avatar_url : null;
  const displayInitials = (
    profile?.full_name?.trim().charAt(0) ||
    user?.email?.charAt(0) ||
    'U'
  ).toUpperCase();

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
      // Error surfaced via updateMutation.error
    }
  }

  if (profileQuery.isLoading || roleQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-text-secondary">
        <Loader2 className="h-6 w-6 animate-spin text-apex-500" aria-hidden="true" />
        <p className="text-sm font-medium">Cargando tu perfil...</p>
      </div>
    );
  }

  if (profileQuery.isError) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-2xl rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-sm text-red-200"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
          <div>
            <h1 className="font-display text-base font-semibold text-text-primary">
              No se pudo cargar tu perfil
            </h1>
            <p className="mt-1 text-red-200/90">
              {profileQuery.error instanceof Error
                ? profileQuery.error.message
                : 'Verifica que la migración 0001_core_auth_roles.sql esté aplicada en Supabase.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
          Mi perfil
        </h1>
        <p className="text-sm text-text-secondary">
          Administra tu información pública en APEX Pro. Tu rol y estado de verificación se
          gestionan de forma segura en el servidor.
        </p>
      </div>

      {/* Identity Summary Card */}
      <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={profile?.full_name || 'Avatar de usuario'}
                className="h-16 w-16 rounded-2xl border border-border-strong object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-apex-500/30 bg-apex-500/15 font-display text-2xl font-bold text-apex-400">
                {displayInitials}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-display text-lg font-bold text-text-primary">
                  {profile?.full_name || 'Sin nombre configurado'}
                </h2>
                {profile?.is_verified && (
                  <span
                    title="Cuenta verificada"
                    className="inline-flex items-center gap-1 rounded-full bg-apex-500/15 px-2 py-0.5 text-xs font-semibold text-apex-400"
                  >
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Verificado
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-text-secondary">
                {profile?.username ? `@${profile.username}` : 'Sin nombre de usuario aún'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${roleInfo.badgeClass}`}
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Rol: {roleInfo.label}
            </span>
          </div>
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

      {/* Editable Profile Form */}
      <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
        <div className="mb-5">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            Información editable
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            Solo puedes modificar tu nombre de usuario, nombre completo, biografía y ciudad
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
            <span>Perfil actualizado correctamente.</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-username"
                className="mb-1.5 block text-sm font-medium text-text-secondary"
              >
                Usuario (username)
              </label>
              <div className="relative">
                <AtSign
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  id="profile-username"
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setSaveSuccess(false);
                  }}
                  placeholder="tu_usuario"
                  maxLength={30}
                  className="h-11 w-full rounded-xl border border-border-subtle bg-surface-base pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors focus:border-apex-500 focus:outline-none"
                />
              </div>
              {fieldErrors.username ? (
                <p className="mt-1.5 text-xs text-red-400">{fieldErrors.username}</p>
              ) : (
                <p className="mt-1.5 text-xs text-text-muted">
                  3–30 caracteres: minúsculas, números y guion bajo.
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
                placeholder="Ej. Managua, San José, Ciudad de México"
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
              placeholder="Cuéntale a la comunidad qué vendes o qué te interesa..."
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
    </div>
  );
}
