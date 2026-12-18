import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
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
  ShieldCheck,
} from 'lucide-react';
import {
  checkSupabaseConnection,
  supabaseConfigStatus,
  type SupabaseHealthResult,
} from './lib/supabase';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 0,
      refetchOnWindowFocus: false,
    },
  },
});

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
      'Google OAuth PKCE, login/registro con Zod, AppShell responsivo, /perfil con CLS y rutas legales.',
    migration: '0001_core_auth_roles.sql',
    completed: false,
  },
  {
    stage: 2,
    title: 'Catálogo de Productos y Búsqueda',
    summary:
      'Explorador con filtros seguros, ficha de producto, precios en BIGINT y registro de vistas por RPC.',
    migration: '0002_catalog_products.sql',
    completed: false,
  },
  {
    stage: 3,
    title: 'Publicación Multimedia y Recortador de Video',
    summary:
      'Subida de hasta 10 medios y recortador de video nativo (15s–90s) con políticas RLS en Storage.',
    migration: '0003_storage_product_media.sql',
    completed: false,
  },
  {
    stage: 4,
    title: 'Reels Verticales y Descubrimiento',
    summary:
      'Feed vertical full-viewport con scroll-snap, IntersectionObserver y carrusel recomendado.',
    migration: '0004_reels_discovery_indexes.sql',
    completed: false,
  },
  {
    stage: 5,
    title: 'Chat Privado en Tiempo Real',
    summary:
      'Mensajería en canales Realtime privados (private: true), recibos de lectura y adjuntos firmados.',
    migration: '0005_private_chat_realtime.sql',
    completed: false,
  },
  {
    stage: 6,
    title: 'Carrito, Checkout Atómico y Escrow',
    summary:
      'Órdenes multi-vendedor en BIGINT (amount_minor) y comisión 15%/85% calculada vía RPCs SECURITY DEFINER.',
    migration: '0006_orders_escrow_rpcs.sql',
    completed: false,
  },
  {
    stage: 7,
    title: 'Panel Administrativo y Auditoría',
    summary:
      'Métricas globales, moderación de catálogo, supervisión escrow y bitácora inmutable audit_logs.',
    migration: '0007_admin_moderation_audit.sql',
    completed: false,
  },
  {
    stage: 8,
    title: 'Endurecimiento Final y Producción Comercial',
    summary:
      'Code-splitting, auditoría integral RLS/Advisors, CSP verificada y lanzamiento en Cloudflare Pages.',
    migration: '0008_hardening_rls_audit.sql',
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

function StageZeroDashboard() {
  const healthQuery = useQuery<SupabaseHealthResult>({
    queryKey: ['supabase-health'],
    queryFn: ({ signal }) => checkSupabaseConnection(signal),
    enabled: supabaseConfigStatus.isConfigured,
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
        healthQuery.data.latencyMs !== null ? ` · Latencia: ${healthQuery.data.latencyMs} ms` : ''
      }`;
    } else {
      networkStatus = 'error';
      networkDetail =
        healthQuery.data?.message ?? 'No se pudo validar la respuesta de Supabase.';
    }
  }

  const allGreen = urlStatus === 'ok' && keyStatus === 'ok' && networkStatus === 'ok';

  return (
    <div className="min-h-screen bg-surface-base text-text-primary">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-border-subtle bg-surface-elevated/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-apex-500 font-display text-lg font-extrabold text-surface-base">
              A
            </span>
            <div>
              <span className="font-display text-base font-bold tracking-tight text-text-primary sm:text-lg">
                APEX <span className="text-apex-400">Pro</span>
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-apex-500/35 bg-apex-500/10 px-3 py-1 text-xs font-semibold text-apex-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Etapa 0 Activa
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero */}
        <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-apex-400">
                Fundación Limpia · Construcción Incremental
              </p>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-text-primary sm:text-4xl">
                APEX Pro — Etapa 0 Activa
              </h1>
              <p className="text-sm leading-relaxed text-text-secondary sm:text-base">
                Base técnica limpia sobre React 19, Vite, TypeScript estricto y Tailwind CSS v4,
                lista para desplegar cada módulo de negocio etapa por etapa con seguridad y
                migraciones SQL versionadas.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-base px-4 py-2.5 text-xs">
              <Database className="h-4 w-4 text-apex-400" aria-hidden="true" />
              <span className="text-text-secondary">Progreso:</span>
              <span className="font-semibold tabular-nums text-text-primary">1 / 9 etapas</span>
            </div>
          </div>
        </section>

        {/* Live Diagnostics */}
        <section
          aria-labelledby="diagnostics-heading"
          className="rounded-2xl border border-border-subtle bg-surface-elevated p-6 sm:p-8"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="diagnostics-heading"
                className="font-display text-lg font-bold text-text-primary"
              >
                Diagnóstico de entorno y Supabase
              </h2>
              <p className="mt-1 text-xs text-text-secondary">
                Validación en vivo de variables públicas y conectividad HTTP. Las credenciales
                nunca se muestran ni se registran en consola.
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
              ? 'Entorno verificado y en línea. Todo listo para avanzar a la Etapa 1 (Identidad, Auth OAuth y RBAC).'
              : 'Cuando VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY estén configuradas en Vercel/entorno local y respondan con HTTP 200, el diagnóstico quedará en verde.'}
          </div>
        </section>

        {/* Roadmap Summary (Stages 0 - 8) */}
        <section
          aria-labelledby="roadmap-heading"
          className="rounded-2xl border border-border-subtle bg-surface-elevated p-6 sm:p-8"
        >
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="roadmap-heading" className="font-display text-lg font-bold text-text-primary">
                Hoja de ruta — Etapas 0 a 8
              </h2>
              <p className="mt-1 text-xs text-text-secondary">
                Seguimiento sincronizado con <code className="text-text-primary">docs/ROADMAP_TRACKER.md</code>.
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

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-5 text-xs text-text-muted">
          <span>© 2026 APEX Pro</span>
          <span>React 19 · Vite · TypeScript Strict · Tailwind CSS v4 · Supabase</span>
        </footer>
      </main>
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<StageZeroDashboard />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
