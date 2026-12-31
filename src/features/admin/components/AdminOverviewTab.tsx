import {
  AlertCircle,
  AlertTriangle,
  DollarSign,
  KeyRound,
  Loader2,
  Package,
  Scale,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatMinorCurrency } from '../../../lib/money';
import { formatUsernameHandle } from '../../../lib/sanitize';
import { useAdminDashboardSnapshotQuery } from '../queries';

export function AdminOverviewTab({ enabled }: { enabled: boolean }) {
  const snapshotQuery = useAdminDashboardSnapshotQuery(enabled);

  if (snapshotQuery.isLoading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-elevated text-sm text-text-secondary">
        <Loader2 className="h-5 w-5 animate-spin text-apex-400" aria-hidden="true" />
        <span>Calculando snapshot en vivo desde PostgreSQL...</span>
      </div>
    );
  }

  if (snapshotQuery.isError || !snapshotQuery.data) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-sm text-red-200"
      >
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
        <span>
          {snapshotQuery.error instanceof Error
            ? snapshotQuery.error.message
            : 'No se pudo cargar el resumen operativo.'}
        </span>
      </div>
    );
  }

  const { metrics, alerts, generated_at } = snapshotQuery.data;

  const kpis = [
    {
      label: 'GMV transaccionado',
      value: formatMinorCurrency(metrics.gmv_minor),
      detail: `${metrics.total_orders} órdenes totales (${metrics.released_orders} liberadas)`,
      icon: TrendingUp,
      accent: 'text-apex-400',
    },
    {
      label: 'En Pago Protegido',
      value: formatMinorCurrency(metrics.protected_holding_minor),
      detail: `${metrics.paid_held_orders} retenidas · ${metrics.disputed_orders} disputadas`,
      icon: ShieldCheck,
      accent: 'text-sky-300',
    },
    {
      label: 'Ingresos por tarifas',
      value: formatMinorCurrency(metrics.fee_revenue_minor),
      detail: 'Cuenta platform:fee_revenue:USD',
      icon: DollarSign,
      accent: 'text-emerald-300',
    },
    {
      label: 'Disputas abiertas',
      value: String(metrics.open_disputes),
      detail:
        metrics.overdue_disputes > 0
          ? `${metrics.overdue_disputes} con SLA de 48 h vencido`
          : 'Todas dentro del SLA de 48 h',
      icon: Scale,
      accent: metrics.overdue_disputes > 0 ? 'text-red-400' : 'text-orange-300',
    },
    {
      label: 'Usuarios registrados',
      value: String(metrics.total_users),
      detail: `${metrics.flagged_messages_7d} mensajes marcados (7 d)`,
      icon: Users,
      accent: 'text-text-primary',
    },
    {
      label: 'Publicaciones activas',
      value: String(metrics.active_products),
      detail: `${metrics.pin_locked_orders} órdenes con alerta PIN`,
      icon: Package,
      accent: 'text-text-primary',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
        <span>Métricas consolidadas del Libro Mayor de Doble Entrada y operaciones</span>
        <span>
          Actualizado:{' '}
          {new Date(generated_at).toLocaleString('es-NI', {
            dateStyle: 'short',
            timeStyle: 'medium',
          })}
        </span>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map(({ label, value, detail, icon: Icon, accent }) => (
          <div
            key={label}
            className="rounded-2xl border border-border-subtle bg-surface-elevated p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-text-secondary">{label}</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-surface-muted text-text-secondary">
                <Icon className={`h-4 w-4 ${accent}`} aria-hidden="true" />
              </span>
            </div>
            <p className={`mt-2 font-display text-2xl font-extrabold tabular-nums ${accent}`}>
              {value}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">{detail}</p>
          </div>
        ))}
      </div>

      {/* Antifraud Alert Panels */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Flagged Messages */}
        <section className="rounded-2xl border border-amber-500/30 bg-surface-elevated p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-text-primary">
              <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Mensajes marcados
            </h3>
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
              {alerts.flagged_messages.length}
            </span>
          </div>

          {alerts.flagged_messages.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface-base p-4 text-center text-xs text-text-muted">
              Sin mensajes con riesgo anti-phishing recientes.
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {alerts.flagged_messages.map((msg) => (
                <li
                  key={msg.id}
                  className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-amber-300">
                      {formatUsernameHandle(msg.sender_username) || '@usuario'}
                    </strong>
                    <span className="text-[10px] text-text-muted">
                      {new Date(msg.created_at).toLocaleDateString('es-NI')}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-text-secondary">
                    {msg.body || '(sin texto)'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* PIN Lockouts */}
        <section className="rounded-2xl border border-red-500/30 bg-surface-elevated p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-text-primary">
              <KeyRound className="h-4 w-4 text-red-400" aria-hidden="true" />
              Bloqueos de PIN
            </h3>
            <span className="rounded-full bg-red-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-red-300">
              {alerts.pin_lockouts.length}
            </span>
          </div>

          {alerts.pin_lockouts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface-base p-4 text-center text-xs text-text-muted">
              Sin intentos sospechosos de PIN presencial.
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {alerts.pin_lockouts.map((alert) => (
                <li
                  key={alert.order_id}
                  className="rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-text-primary">
                      {alert.order_number}
                    </span>
                    <span className="font-semibold text-red-300">
                      {alert.pickup_pin_attempts} intentos
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-text-secondary">
                    Vendedor: {formatUsernameHandle(alert.seller_username)} · Comprador:{' '}
                    {formatUsernameHandle(alert.buyer_username)}
                  </p>
                  {alert.pickup_pin_locked_until && (
                    <p className="mt-1 text-[10px] text-red-300/90">
                      Bloqueo hasta{' '}
                      {new Date(alert.pickup_pin_locked_until).toLocaleString('es-NI', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Collusion Pairs */}
        <section className="rounded-2xl border border-orange-500/30 bg-surface-elevated p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-text-primary">
              <AlertTriangle className="h-4 w-4 text-orange-400" aria-hidden="true" />
              Actividad repetitiva (7 d)
            </h3>
            <span className="rounded-full bg-orange-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-orange-300">
              {alerts.collusion_pairs.length}
            </span>
          </div>

          {alerts.collusion_pairs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border-strong bg-surface-base p-4 text-center text-xs text-text-muted">
              Sin pares comprador/vendedor con ≥3 órdenes en 7 días.
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {alerts.collusion_pairs.map((pair) => (
                <li
                  key={`${pair.buyer_id}-${pair.seller_id}`}
                  className="rounded-xl border border-orange-500/25 bg-orange-500/5 p-3 text-xs"
                >
                  <p className="font-semibold text-text-primary">
                    {formatUsernameHandle(pair.buyer_username)} ↔{' '}
                    {formatUsernameHandle(pair.seller_username)}
                  </p>
                  <p className="mt-1 text-[11px] text-orange-200">
                    {pair.orders_7d} órdenes · {formatMinorCurrency(pair.total_minor_7d)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
