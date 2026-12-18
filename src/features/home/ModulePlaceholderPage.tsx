import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, type LucideIcon } from 'lucide-react';

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
  phaseLabel: string;
  icon: LucideIcon;
}

export function ModulePlaceholderPage({
  title,
  description,
  phaseLabel,
  icon: Icon,
}: ModulePlaceholderPageProps) {
  useEffect(() => {
    document.title = `${title} • APEX Pro`;
  }, [title]);

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-border-subtle bg-surface-elevated p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-apex-500/15 text-apex-400">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-apex-400">
            {phaseLabel}
          </p>
          <h1 className="font-display text-2xl font-bold text-text-primary">{title}</h1>
          <p className="text-sm leading-relaxed text-text-secondary">{description}</p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border-subtle pt-5">
        <Link
          to="/perfil"
          className="inline-flex h-10 items-center rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600"
        >
          Ir a mi perfil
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
