import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Circle,
  Database,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  checkSupabaseConnection,
  supabaseConfigStatus,
  type SupabaseHealthResult,
} from '../../lib/supabase';

interface RoadmapStage {
  stage: number;
  title: string;
  summary: string;
  migration: string;
  completed: boolean;
}

const ROADMAP_STAGES: readonly RoadmapStage[] = [
  {
    stage: 0,
    title: 'Fundación Limpia y Diagnóstico',
    summary:
      'Stack base React 19 + Vite + TS + Tailwind v4, reglas AGENTS.md, despliegue dual y diagnóstico Supabase.',
    migration: 'Conectividad base',
    completed: true,
  },
  {
    stage: 1,
    title: 'Identidad, Auth OAuth, RBAC y Perfil',
    summary:
      'Google OAuth PKCE, login/registro con Zod, recuperación, AppShell responsivo, /perfil con CLS y rutas legales.',
    migration: '0001_auth_roles_profiles.sql',
    completed: true,
  },
  {
    stage: 2,
    title: 'Catálogo, Publicación Foto-Primero y Pipeline $0',
    summary:
      'WebP sin EXIF en Web Worker, recorte de video ≤30s, Gateway R2, /publicar, /editar/:id, Mis productos y grid.',
    migration: '0002_catalog_media.sql',
    completed: true,
  },
  {
    stage: 3,
    title: 'RLS Anon, Búsqueda ES, Ficha, Likes y Reels 60 FPS',
    summary:
      'Separación RLS anon/auth, búsqueda es_sin_tildes + pg_trgm, /p/:slug, Guest Gate y motor /reels a 60 FPS.',
    migration: '0003_search_likes_discovery.sql',
    completed: true,
  },
  {
    stage: 4,
    title: 'Checkout Multi-Vendedor, Libro Mayor y QR/PIN',
    summary:
      'Carrito multi-vendedor, Pago Protegido con doble entrada inmutable, QR/PIN presencial, foto de envío 48 h y hotfixes Etapa 3.',
    migration: '0004_orders_ledger_qr.sql',
    completed: true,
  },
  {
    stage: 5,
    title: 'Chat Privado estilo WhatsApp y Ofertas',
    summary:
      'Layout multipantalla con --kb-inset, Realtime privado, cursores seq, cola offline IndexedDB, ofertas y escudo anti-phishing.',
    migration: '0005_chat_private_realtime.sql',
    completed: true,
  },
  {
    stage: 6,
    title: 'Telemetría por Lotes, Recomendaciones Híbridas y Reseñas',
    summary:
      'Cola keepalive (visibilitychange + pagehide), compactación nocturna pg_cron, feed personalizado, productos similares y reseñas verificadas post-orden.',
    migration: '0006_recs_telemetry_reviews.sql',
    completed: true,
  },
  {
    stage: 7,
    title: 'Panel Administrativo Live, Disputas y Antifraude',
    summary:
      'Panel /admin con canal privado Realtime, War Room de disputas (SLA 48 h), moderación, insignias verificadas, antifraude y auditoría inmutable.',
    migration: '0007_admin_disputes_audit.sql',
    completed: true,
  },
  {
    stage: 8,
    title: 'HMAC Bancario, PWA, Edge SEO y Producción Cloudflare',
    summary:
      'Webhooks Bancarios HMAC, Code-Splitting, Auditoría RLS, Edge SEO WhatsApp, PWA + Web Push, Backups R2 y Producción en Cloudflare Pages.',
    migration: '0008_hardening_pwa_production.sql',
    completed: false,
  },
];

interface DiagnosticRowProps {
  icon: typeof Globe;
  label: string;
  detail: string;
  status: 'ok' | 'error' | 'loading';
}

function DiagnosticRow({ icon: Icon, label, detail, status }: DiagnosticRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-border-subtle bg-surface-base p-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-text-secondary">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text-primary">{label}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">{detail}</p>
        </div>
      </div>

      <span className="shrink-0 pt-0.5">
        {status === 'loading' && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface-muted px-2.5 py-1 text-xs font-medium text-text-secondary">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-apex-400" aria-hidden="true" />
            Probando
          </span>
        )}
        {status === 'ok' && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-apex-500/35 bg-apex-500/15 px-2.5 py-1 text-xs font-semibold text-apex-400">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            OK
          </span>
        )}
        {status === 'error' && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-red-300">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Atención
          </span>
        )}
      </span>
    </div>
  );
}

export function DiagnosticsPage() {
  useEffect(() => {
    document.title = 'Diagnóstico • APEX Pro';
  }, []);

  const healthQuery = useQuery<SupabaseHealthResult>({
    queryKey: ['supabase-health'],
    queryFn: ({ signal }) => checkSupabaseConnection(signal),
    enabled: supabaseConfigStatus.isConfigured,
    retry: 0,
  });

  const urlStatus: 'ok' | 'error' =
    supabaseConfigStatus.hasUrl && supabaseConfigStatus.isValidUrl ? 'ok' : 'error';
  const keyStatus: 'ok' | 'error' = supabaseConfigStatus.hasAnonKey ? 'ok' : 'error';

  let networkStatus: 'ok' | 'error' | 'loading' = 'error';
  let networkDetail =
    supabaseConfigStatus.errorMessage ??
    'Pendiente de configurar variables de entorno para verificar la red.';

  if (supabaseConfigStatus.isConfigured) {
    if (healthQuery.isPending || healthQuery.isFetching) {
      networkStatus = 'loading';
      networkDetail = 'Verificando respuesta HTTP con el gateway de Supabase...';
    } else if (healthQuery.data?.connected) {
      networkStatus = 'ok';
      networkDetail = `${healthQuery.data.message}${
        healthQuery.data.latencyMs !== null
          ? ` · Latencia: ${healthQuery.data.latencyMs} ms`
          : ''
      }`;
    } else {
      networkStatus = 'error';
      networkDetail =
        healthQuery.data?.message ?? 'No se pudo validar la respuesta de Supabase.';
    }
  }

  const allGreen = urlStatus === 'ok' && keyStatus === 'ok' && networkStatus === 'ok';
  const completedCount = ROADMAP_STAGES.filter((s) => s.completed).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-apex-400">
            Herramienta técnica · Etapa 0 preservada
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Diagnóstico de entorno y Supabase
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Validación en vivo de variables públicas y conectividad HTTP sin exponer llaves.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start rounded-xl border border-border-subtle bg-surface-elevated px-4 py-2 text-xs sm:self-auto">
          <Database className="h-4 w-4 text-apex-400" aria-hidden="true" />
          <span className="text-text-secondary">Progreso:</span>
          <span className="font-semibold tabular-nums text-text-primary">
            {completedCount} / {ROADMAP_STAGES.length} etapas
          </span>
        </div>
      </div>

      {/* Live Diagnostics */}
      <section
        aria-labelledby="diagnostics-heading"
        className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="diagnostics-heading"
              className="font-display text-lg font-bold text-text-primary"
            >
              Estado de conexión Supabase
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Comprueba que el entorno pueda comunicarse con el servicio Auth de Supabase.
            </p>
          </div>

          <button
            id="retry-supabase-btn"
            type="button"
            disabled={!supabaseConfigStatus.isConfigured || healthQuery.isFetching}
            onClick={() => void healthQuery.refetch()}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-3.5 text-xs font-semibold text-text-primary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${healthQuery.isFetching ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Reprobar conexión
          </button>
        </div>

        <div className="space-y-3">
          <DiagnosticRow
            icon={Globe}
            label="VITE_SUPABASE_URL"
            detail={
              urlStatus === 'ok'
                ? 'Variable presente con formato de URL HTTPS válido (valor protegido).'
                : !supabaseConfigStatus.hasUrl
                  ? 'No detectada en este entorno. Configúrala en .env.local o en Vercel.'
                  : 'Presente, pero no tiene un formato de URL válido.'
            }
            status={urlStatus}
          />

          <DiagnosticRow
            icon={KeyRound}
            label="VITE_SUPABASE_ANON_KEY"
            detail={
              keyStatus === 'ok'
                ? 'Llave pública anon detectada en el entorno (valor oculto por seguridad).'
                : 'No detectada en este entorno. Configúrala en .env.local o en Vercel.'
            }
            status={keyStatus}
          />

          <DiagnosticRow
            icon={Activity}
            label="Conexión de red con Supabase"
            detail={networkDetail}
            status={networkStatus}
          />
        </div>

        <div
          className={`mt-5 rounded-xl border px-4 py-3 text-xs font-medium ${
            allGreen
              ? 'border-apex-500/35 bg-apex-500/10 text-emerald-200'
              : 'border-border-subtle bg-surface-base text-text-secondary'
          }`}
        >
          {allGreen
            ? 'Entorno verificado y en línea. La conectividad con Supabase está operativa.'
            : 'Cuando VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY estén configuradas en Vercel/entorno local y respondan con HTTP 200, el diagnóstico quedará en verde.'}
        </div>
      </section>

      {/* Roadmap Summary */}
      <section
        aria-labelledby="roadmap-heading"
        className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="roadmap-heading"
              className="font-display text-lg font-bold text-text-primary"
            >
              Hoja de ruta — Etapas 0 a 8
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Sincronizado con <code className="text-text-primary">docs/ROADMAP_TRACKER.md</code>.
            </p>
          </div>
          <span className="rounded-lg border border-border-subtle bg-surface-base px-2.5 py-1 text-xs font-medium text-text-secondary">
            Vercel Preview + Cloudflare Pages Prod
          </span>
        </div>

        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ROADMAP_STAGES.map((item) => (
            <li
              key={item.stage}
              className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                item.completed
                  ? 'border-apex-500/40 bg-apex-500/10'
                  : 'border-border-subtle bg-surface-base'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-display text-xs font-bold uppercase tracking-wider ${
                      item.completed ? 'text-apex-400' : 'text-text-muted'
                    }`}
                  >
                    Etapa {item.stage}
                  </span>

                  {item.completed ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-apex-500/20 px-2 py-0.5 text-[11px] font-semibold text-apex-400">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Completado
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-text-muted">
                      <Circle className="h-3 w-3" aria-hidden="true" />
                      Pendiente
                    </span>
                  )}
                </div>

                <h3 className="mt-2 font-display text-sm font-bold text-text-primary">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">
                  {item.summary}
                </p>
              </div>

              <p className="mt-3 border-t border-border-subtle/70 pt-2.5 font-mono text-[11px] text-text-muted">
                {item.migration}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
