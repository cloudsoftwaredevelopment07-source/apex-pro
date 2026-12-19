import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarClock, type LucideIcon } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';

interface UpcomingStagePageProps {
  title: string;
  stageLabel: string;
  description: string;
  highlights: readonly string[];
  icon: LucideIcon;
}

export function UpcomingStagePage({
  title,
  stageLabel,
  description,
  highlights,
  icon: Icon,
}: UpcomingStagePageProps) {
  const { user } = useAuth();

  useEffect(() => {
    document.title = `${title} • APEX Pro`;
  }, [title]);

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-border-subtle bg-surface-elevated p-6 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-apex-500/15 text-apex-400">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>

        <div className="space-y-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-apex-500/35 bg-apex-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-apex-400">
            <CalendarClock className="h-3 w-3" aria-hidden="true" />
            Próxima etapa · {stageLabel}
          </span>

          <h1 className="font-display text-2xl font-bold text-text-primary">{title}</h1>
          <p className="text-sm leading-relaxed text-text-secondary">{description}</p>
        </div>
      </div>

      {highlights.length > 0 && (
        <ul className="mt-6 space-y-2 rounded-xl border border-border-subtle bg-surface-base p-4 text-xs text-text-secondary">
          {highlights.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-apex-500"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border-subtle pt-5">
        <Link
          to={user ? '/perfil' : '/auth'}
          className="inline-flex h-10 items-center rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
        >
          {user ? 'Ir a mi perfil' : 'Iniciar sesión'}
        </Link>
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-strong bg-surface-muted px-4 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
