import { Loader2, ScrollText } from 'lucide-react';
import { formatUsernameHandle } from '../../../lib/sanitize';
import { useAdminAuditLogsQuery } from '../queries';

export function AdminAuditLogsTab({ enabled }: { enabled: boolean }) {
  const logsQuery = useAdminAuditLogsQuery(enabled);

  if (logsQuery.isLoading) {
    return (
      <div className="flex min-h-[200px] items-center justify-center gap-2 rounded-2xl border border-border-subtle bg-surface-elevated text-sm text-text-secondary">
        <Loader2 className="h-5 w-5 animate-spin text-apex-400" aria-hidden="true" />
        <span>Cargando bitácora inmutable...</span>
      </div>
    );
  }

  if (logsQuery.isError) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-sm text-red-200"
      >
        {logsQuery.error.message}
      </div>
    );
  }

  const logs = logsQuery.data ?? [];

  if (logs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong bg-surface-elevated px-4 py-14 text-center">
        <ScrollText className="h-8 w-8 text-text-muted" aria-hidden="true" />
        <p className="text-sm font-semibold text-text-primary">
          Bitácora de auditoría vacía
        </p>
        <p className="max-w-sm text-xs text-text-secondary">
          Cada resolución de disputa, moderación de producto y cambio de gobernanza se
          registrará aquí de forma estrictamente inmutable (append-only).
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="border-b border-border-subtle bg-surface-muted/60 text-[11px] uppercase tracking-wider text-text-muted">
            <tr>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Admin</th>
              <th className="px-4 py-3">Acción</th>
              <th className="px-4 py-3">Objetivo</th>
              <th className="px-4 py-3">Motivo</th>
              <th className="px-4 py-3">Detalle JSON</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle/70 align-top">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-surface-muted/35">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-text-muted">
                  {new Date(log.created_at).toLocaleString('es-NI', {
                    dateStyle: 'short',
                    timeStyle: 'medium',
                  })}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-apex-400">
                  {formatUsernameHandle(log.admin?.username) || '@admin'}
                </td>
                <td className="px-4 py-3">
                  <code className="rounded bg-surface-base px-2 py-0.5 font-mono text-[11px] text-text-primary">
                    {log.action}
                  </code>
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full border border-border-strong bg-surface-muted px-2 py-0.5 text-[10px] font-medium uppercase text-text-secondary">
                    {log.target_type}
                  </span>
                  <p className="mt-1 max-w-[140px] truncate font-mono text-[10px] text-text-muted">
                    {log.target_id}
                  </p>
                </td>
                <td className="max-w-[240px] px-4 py-3 text-text-secondary">
                  {log.reason || '—'}
                </td>
                <td className="px-4 py-3">
                  <details className="group">
                    <summary className="cursor-pointer select-none font-semibold text-sky-300 hover:underline">
                      Ver JSON
                    </summary>
                    <pre className="mt-2 max-h-48 max-w-[280px] overflow-auto rounded-lg border border-border-subtle bg-surface-base p-2 font-mono text-[10px] text-text-secondary">
                      {JSON.stringify(log.metadata ?? {}, null, 2)}
                    </pre>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
