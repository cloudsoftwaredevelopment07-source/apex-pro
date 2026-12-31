import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  PackageCheck,
  Radio,
  RefreshCw,
  Scale,
  ScrollText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AdminAuditLogsTab } from './components/AdminAuditLogsTab';
import { AdminDisputesWarRoom } from './components/AdminDisputesWarRoom';
import { AdminModerationTab } from './components/AdminModerationTab';
import { AdminOverviewTab } from './components/AdminOverviewTab';
import { AdminUsersGovernanceTab } from './components/AdminUsersGovernanceTab';
import { useAdminLiveRealtime } from './hooks/useAdminLiveRealtime';
import { useAdminOpenDisputesCountQuery } from './queries';

type AdminTab = 'overview' | 'disputes' | 'moderation' | 'users' | 'audit';

export function AdminPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const live = useAdminLiveRealtime(true);
  const openDisputesCountQuery = useAdminOpenDisputesCountQuery(true);
  const openDisputesCount = openDisputesCountQuery.data ?? 0;

  useEffect(() => {
    document.title = 'Panel Admin • APEX Pro';
  }, []);

  async function handleManualRefresh() {
    setIsRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard-snapshot'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-disputes'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-open-disputes-count'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] }),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  }

  const tabs: {
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Resumen y Antifraude', icon: LayoutDashboard },
    {
      id: 'disputes',
      label: 'Sala de Disputas',
      icon: Scale,
      badge: openDisputesCount > 0 ? openDisputesCount : undefined,
    },
    { id: 'moderation', label: 'Moderación', icon: PackageCheck },
    { id: 'users', label: 'Usuarios e Insignias', icon: Users },
    { id: 'audit', label: 'Auditoría', icon: ScrollText },
  ];

  return (
    <div className="space-y-6">
      {/* Admin Live Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-apex-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Centro Operativo · Etapa 7
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Panel Administrativo APEX Pro
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${
              live.isLive
                ? 'border-apex-500/40 bg-apex-500/15 text-apex-400'
                : 'border-border-strong bg-surface-elevated text-text-muted'
            }`}
          >
            <Radio
              className={`h-3.5 w-3.5 ${live.isLive ? 'animate-pulse text-apex-400' : ''}`}
              aria-hidden="true"
            />
            {live.isLive ? 'Live · Canal privado' : 'Conectando canal privado...'}
          </span>

          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void handleManualRefresh()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface-elevated px-3 text-xs font-semibold text-text-primary transition-colors hover:bg-surface-muted disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Actualizar
          </button>
        </div>
      </header>

      {/* Responsive 5-Tab Navigation */}
      <nav
        aria-label="Secciones administrativas"
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
      >
        <div
          role="tablist"
          className="inline-flex min-w-max gap-1 rounded-2xl border border-border-subtle bg-surface-elevated p-1.5"
        >
          {tabs.map(({ id, label, icon: Icon, badge }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                id={`admin-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(id)}
                className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-apex-500 text-surface-base'
                    : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
                {badge !== undefined && (
                  <span
                    className={`flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-bold ${
                      isActive
                        ? 'bg-surface-base text-apex-400'
                        : 'bg-orange-500 text-surface-base'
                    }`}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Active Tab View */}
      <div>
        {activeTab === 'overview' && <AdminOverviewTab enabled={true} />}
        {activeTab === 'disputes' && <AdminDisputesWarRoom enabled={true} />}
        {activeTab === 'moderation' && <AdminModerationTab enabled={true} />}
        {activeTab === 'users' && <AdminUsersGovernanceTab enabled={true} />}
        {activeTab === 'audit' && <AdminAuditLogsTab enabled={true} />}
      </div>
    </div>
  );
}
