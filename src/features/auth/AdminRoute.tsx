import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from './AuthProvider';

/**
 * UX-only route guard for administrative views.
 * Real authorization is strictly enforced in PostgreSQL via RLS and private.is_admin().
 */
export function AdminRoute({ children }: { children: ReactNode }) {
  const { user, role, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-text-secondary">
        <Loader2 className="h-6 w-6 animate-spin text-apex-500" aria-hidden="true" />
        <p className="text-sm font-medium">Verificando permisos...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace state={{ from: location }} />;
  }

  if (role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-border-subtle bg-surface-elevated p-6 text-center sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-red-500/35 bg-red-500/15 text-red-400">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-text-primary">
          Acceso restringido
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          Esta sección está reservada exclusivamente para administradores autorizados de
          APEX Pro. La verificación real de permisos se aplica en el servidor.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver al inicio
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
