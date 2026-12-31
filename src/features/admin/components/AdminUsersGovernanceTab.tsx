import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Loader2,
  Mail,
  Phone,
  Search,
  Settings2,
  Shield,
  X,
} from 'lucide-react';
import type { AppRole } from '../../../lib/database.types';
import { formatUsernameHandle, isSafeUrl } from '../../../lib/sanitize';
import { useAuth } from '../../auth/AuthProvider';
import {
  useAdminUpdateUserGovernanceMutation,
  useAdminUsersQuery,
  type AdminUserGovernanceRecord,
} from '../queries';

const ROLE_BADGE_MAP: Record<AppRole, { label: string; className: string }> = {
  admin: {
    label: 'Admin',
    className: 'border-apex-500/40 bg-apex-500/15 text-apex-400',
  },
  moderator: {
    label: 'Moderador',
    className: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  user: {
    label: 'Usuario',
    className: 'border-border-strong bg-surface-muted text-text-secondary',
  },
};

export function AdminUsersGovernanceTab({ enabled }: { enabled: boolean }) {
  const { user: currentAdmin } = useAuth();
  const usersQuery = useAdminUsersQuery(enabled);
  const updateMutation = useAdminUpdateUserGovernanceMutation();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'suspended' | 'admin' | 'moderator'>('all');
  const [editing, setEditing] = useState<AdminUserGovernanceRecord | null>(null);
  const [draftRole, setDraftRole] = useState<AppRole>('user');
  const [flagEmail, setFlagEmail] = useState(false);
  const [flagPhone, setFlagPhone] = useState(false);
  const [flagIdentity, setFlagIdentity] = useState(false);
  const [draftSuspended, setDraftSuspended] = useState(false);
  const [reason, setReason] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) return;
    setDraftRole(editing.role);
    setFlagEmail(editing.verified_flags?.email === true);
    setFlagPhone(editing.verified_flags?.phone === true);
    setFlagIdentity(editing.verified_flags?.identity === true);
    setDraftSuspended(editing.is_suspended === true);
    setReason('');
    setModalError(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !updateMutation.isPending) setEditing(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing, updateMutation.isPending]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (usersQuery.data ?? []).filter((u) => {
      if (filter === 'suspended' && !u.is_suspended) return false;
      if (filter === 'admin' && u.role !== 'admin') return false;
      if (filter === 'moderator' && u.role !== 'moderator') return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.full_name.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q)
      );
    });
  }, [usersQuery.data, search, filter]);

  async function handleSaveGovernance(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    setModalError(null);
    setFeedback(null);

    if (reason.trim().length < 5) {
      setModalError('Escribe un motivo para auditoría (mín. 5 caracteres).');
      return;
    }

    try {
      await updateMutation.mutateAsync({
        targetUserId: editing.id,
        role: draftRole,
        verifiedFlags: {
          email: flagEmail,
          phone: flagPhone,
          identity: flagIdentity,
        },
        isSuspended: draftSuspended,
        reason: reason.trim(),
      });
      setFeedback(`Gobernanza actualizada para ${formatUsernameHandle(editing.username)}.`);
      setEditing(null);
    } catch (err: unknown) {
      setModalError(
        err instanceof Error ? err.message : 'No se pudo guardar la gobernanza.',
      );
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por @usuario, nombre o ciudad..."
            className="h-10 w-full rounded-xl border border-border-subtle bg-surface-elevated pr-4 pl-10 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
          />
        </div>
        <select
          aria-label="Filtrar usuarios"
          value={filter}
          onChange={(e) =>
            setFilter(e.target.value as 'all' | 'suspended' | 'admin' | 'moderator')
          }
          className="h-10 rounded-xl border border-border-subtle bg-surface-elevated px-3 text-sm text-text-primary focus:border-apex-500 focus:outline-none"
        >
          <option value="all">Todos los usuarios</option>
          <option value="admin">Administradores</option>
          <option value="moderator">Moderadores</option>
          <option value="suspended">Suspendidos</option>
        </select>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-apex-500/40 bg-apex-500/10 px-4 py-3 text-xs font-medium text-emerald-100"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-apex-400" aria-hidden="true" />
          {feedback}
        </div>
      )}

      {usersQuery.isLoading ? (
        <div className="flex min-h-[200px] items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-elevated text-sm text-text-secondary">
          <Loader2 className="h-5 w-5 animate-spin text-apex-400" aria-hidden="true" />
          <span>Cargando usuarios y roles...</span>
        </div>
      ) : usersQuery.isError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-sm text-red-200"
        >
          {usersQuery.error.message}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border-strong bg-surface-elevated p-10 text-center text-xs text-text-muted">
          No hay usuarios que coincidan con la búsqueda.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-border-subtle bg-surface-muted/60 text-[11px] uppercase tracking-wider text-text-muted">
                <tr>
                  <th className="px-4 py-3">Usuario</th>
                  <th className="px-4 py-3">Rol</th>
                  <th className="px-4 py-3">Insignias verificadas</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Gobernanza</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/70">
                {filtered.map((u) => {
                  const avatar = isSafeUrl(u.avatar_url) ? u.avatar_url : null;
                  const roleMeta = ROLE_BADGE_MAP[u.role];
                  const initial = (u.full_name || u.username || 'U').charAt(0).toUpperCase();

                  return (
                    <tr key={u.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {avatar ? (
                            <img
                              src={avatar}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-full border border-border-strong object-cover"
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-apex-500/15 font-display text-xs font-bold text-apex-400">
                              {initial}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-text-primary">
                              {u.full_name || formatUsernameHandle(u.username)}
                            </p>
                            <p className="truncate text-[11px] text-text-muted">
                              {formatUsernameHandle(u.username)}
                              {u.city ? ` · ${u.city}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleMeta.className}`}
                        >
                          <Shield className="h-3 w-3" aria-hidden="true" />
                          {roleMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                              u.verified_flags?.email
                                ? 'border-apex-500/35 bg-apex-500/10 text-apex-400'
                                : 'border-border-subtle bg-surface-base text-text-muted/70'
                            }`}
                          >
                            <Mail className="h-2.5 w-2.5" aria-hidden="true" />
                            Correo
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                              u.verified_flags?.phone
                                ? 'border-apex-500/35 bg-apex-500/10 text-apex-400'
                                : 'border-border-subtle bg-surface-base text-text-muted/70'
                            }`}
                          >
                            <Phone className="h-2.5 w-2.5" aria-hidden="true" />
                            Teléfono
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                              u.verified_flags?.identity
                                ? 'border-apex-500/35 bg-apex-500/10 text-apex-400'
                                : 'border-border-subtle bg-surface-base text-text-muted/70'
                            }`}
                          >
                            <BadgeCheck className="h-2.5 w-2.5" aria-hidden="true" />
                            Identidad
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {u.is_suspended ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                            <Ban className="h-3 w-3" aria-hidden="true" />
                            Suspendido
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-apex-500/35 bg-apex-500/10 px-2 py-0.5 text-[10px] font-semibold text-apex-400">
                            Activo
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditing(u)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-surface-base px-3 text-[11px] font-semibold text-text-primary hover:border-apex-500/50 hover:text-apex-400"
                        >
                          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Gestionar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Governance Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="governance-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !updateMutation.isPending) {
              setEditing(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
        >
          <form
            onSubmit={(e) => void handleSaveGovernance(e)}
            className="relative max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl sm:p-6"
          >
            <button
              type="button"
              disabled={updateMutation.isPending}
              onClick={() => setEditing(null)}
              aria-label="Cerrar"
              className="absolute top-4 right-4 rounded-lg p-1.5 text-text-muted hover:bg-surface-muted hover:text-text-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="pr-7">
              <h3
                id="governance-modal-title"
                className="font-display text-lg font-bold text-text-primary"
              >
                Gobernanza de {formatUsernameHandle(editing.username)}
              </h3>
              <p className="mt-0.5 text-xs text-text-secondary">
                Todos los cambios quedan registrados en la bitácora inmutable de auditoría.
              </p>
            </div>

            <div>
              <label
                htmlFor="gov-role"
                className="mb-1.5 block text-xs font-medium text-text-secondary"
              >
                Rol del sistema
              </label>
              <select
                id="gov-role"
                value={draftRole}
                onChange={(e) => setDraftRole(e.target.value as AppRole)}
                className="h-10 w-full rounded-xl border border-border-subtle bg-surface-base px-3 text-sm text-text-primary focus:border-apex-500 focus:outline-none"
              >
                <option value="user">Usuario estándar (user)</option>
                <option value="moderator">Moderador (moderator)</option>
                <option value="admin">Administrador (admin)</option>
              </select>
            </div>

            <fieldset className="space-y-2 rounded-xl border border-border-subtle bg-surface-base p-3.5">
              <legend className="px-1 text-xs font-semibold text-text-secondary">
                Insignias de verificación
              </legend>

              <label className="flex cursor-pointer items-center justify-between gap-2 py-1 text-xs">
                <span className="inline-flex items-center gap-2 text-text-primary">
                  <Mail className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                  Correo verificado (email)
                </span>
                <input
                  type="checkbox"
                  checked={flagEmail}
                  onChange={(e) => setFlagEmail(e.target.checked)}
                  className="h-4 w-4 accent-[#00A86B]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-2 py-1 text-xs">
                <span className="inline-flex items-center gap-2 text-text-primary">
                  <Phone className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                  Teléfono verificado (phone)
                </span>
                <input
                  type="checkbox"
                  checked={flagPhone}
                  onChange={(e) => setFlagPhone(e.target.checked)}
                  className="h-4 w-4 accent-[#00A86B]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-2 py-1 text-xs">
                <span className="inline-flex items-center gap-2 text-text-primary">
                  <BadgeCheck className="h-3.5 w-3.5 text-apex-400" aria-hidden="true" />
                  Identidad verificada (identity)
                </span>
                <input
                  type="checkbox"
                  checked={flagIdentity}
                  onChange={(e) => setFlagIdentity(e.target.checked)}
                  className="h-4 w-4 accent-[#00A86B]"
                />
              </label>
            </fieldset>

            <label
              className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                draftSuspended
                  ? 'border-red-500/40 bg-red-500/10 text-red-200'
                  : 'border-border-subtle bg-surface-base text-text-primary'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <Ban className="h-4 w-4 text-red-400" aria-hidden="true" />
                Suspender cuenta
              </span>
              <input
                type="checkbox"
                disabled={currentAdmin?.id === editing.id && !draftSuspended}
                checked={draftSuspended}
                onChange={(e) => setDraftSuspended(e.target.checked)}
                className="h-4 w-4 accent-red-500"
              />
            </label>

            <div>
              <label
                htmlFor="gov-reason"
                className="mb-1.5 block text-xs font-medium text-text-secondary"
              >
                Motivo obligatorio para auditoría (mín. 5 caracteres)
              </label>
              <textarea
                id="gov-reason"
                rows={3}
                maxLength={1000}
                required
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (modalError) setModalError(null);
                }}
                placeholder="Ej. Verificación documental completada o suspensión por fraude..."
                className="w-full rounded-xl border border-border-subtle bg-surface-base px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:border-apex-500 focus:outline-none"
              />
            </div>

            {modalError && (
              <p role="alert" className="flex items-center gap-1.5 text-xs text-red-400">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {modalError}
              </p>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() => setEditing(null)}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-border-strong bg-surface-muted text-xs font-semibold text-text-primary hover:bg-surface-hover"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending || reason.trim().length < 5}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-apex-500 text-xs font-semibold text-surface-base hover:bg-apex-600 disabled:opacity-50"
              >
                {updateMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                Guardar cambios
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
