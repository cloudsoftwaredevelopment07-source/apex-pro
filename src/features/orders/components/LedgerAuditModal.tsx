import { useEffect, useMemo } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  Loader2,
  X,
} from 'lucide-react';
import type { JournalEntryType, OrderLedgerAuditRow } from '../../../lib/database.types';
import { formatMinorCurrency } from '../../../lib/money';
import { useOrderLedgerAuditQuery } from '../queries';

const ENTRY_TYPE_LABELS: Record<JournalEntryType, string> = {
  payment_held: 'Pago Protegido retenido',
  order_released: 'Liberación de fondos',
  order_refunded: 'Reembolso registrado',
  adjustment: 'Ajuste contable',
};

interface GroupedJournalEntry {
  journalEntryId: string;
  entryType: JournalEntryType;
  description: string;
  createdAt: string;
  currencyCode: string;
  postings: OrderLedgerAuditRow[];
  sumMinor: number;
}

interface LedgerAuditModalProps {
  orderId: string | null;
  orderNumber: string;
  onClose: () => void;
}

export function LedgerAuditModal({
  orderId,
  orderNumber,
  onClose,
}: LedgerAuditModalProps) {
  const isOpen = orderId !== null;
  const auditQuery = useOrderLedgerAuditQuery(orderId, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const entries = useMemo<GroupedJournalEntry[]>(() => {
    const rows = auditQuery.data ?? [];
    const map = new Map<string, GroupedJournalEntry>();
    for (const row of rows) {
      const amt = Math.trunc(Number(row.amount_minor));
      const existing = map.get(row.journal_entry_id);
      if (existing) {
        existing.postings.push(row);
        existing.sumMinor += amt;
      } else {
        map.set(row.journal_entry_id, {
          journalEntryId: row.journal_entry_id,
          entryType: row.entry_type,
          description: row.description,
          createdAt: row.entry_created_at,
          currencyCode: row.currency_code,
          postings: [row],
          sumMinor: amt,
        });
      }
    }
    return Array.from(map.values());
  }, [auditQuery.data]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ledger-audit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
    >
      <div className="relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl shadow-black/60 sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar auditoría contable"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5 pr-8">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-apex-500/15 text-apex-400">
            <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="ledger-audit-title"
              className="font-display text-lg font-bold text-text-primary"
            >
              Asiento contable · {orderNumber}
            </h2>
            <p className="text-xs text-text-secondary">
              Libro Mayor de doble entrada inmutable (suma obligatoria = $0.00 por asiento).
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {auditQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-text-secondary">
              <Loader2 className="h-5 w-5 animate-spin text-apex-500" aria-hidden="true" />
              Consultando movimientos en PostgreSQL...
            </div>
          ) : auditQuery.isError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <span>{auditQuery.error.message}</span>
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-xl border border-border-subtle bg-surface-base p-6 text-center text-sm text-text-secondary">
              Aún no existen asientos contables para esta orden. Los asientos se generan
              de forma inmutable al confirmarse el pago.
            </div>
          ) : (
            entries.map((entry) => {
              const balanced = entry.sumMinor === 0;
              return (
                <section
                  key={entry.journalEntryId}
                  className="overflow-hidden rounded-xl border border-border-subtle bg-surface-base"
                >
                  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-muted/50 px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-text-primary">
                        {ENTRY_TYPE_LABELS[entry.entryType]}
                      </p>
                      <p className="text-[11px] text-text-muted">
                        {entry.description} ·{' '}
                        {new Date(entry.createdAt).toLocaleString('es-NI', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                        balanced
                          ? 'border-apex-500/40 bg-apex-500/15 text-apex-400'
                          : 'border-red-500/40 bg-red-500/15 text-red-300'
                      }`}
                    >
                      {balanced ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Suma = {formatMinorCurrency(entry.sumMinor, entry.currencyCode)}
                    </span>
                  </header>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border-subtle/70 text-[11px] uppercase tracking-wider text-text-muted">
                        <tr>
                          <th className="px-4 py-2">Cuenta</th>
                          <th className="px-4 py-2">Tipo</th>
                          <th className="px-4 py-2 text-right">Movimiento</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle/50">
                        {entry.postings.map((p) => {
                          const amt = Math.trunc(Number(p.amount_minor));
                          const formatted = `${amt > 0 ? '+' : ''}${formatMinorCurrency(amt, p.currency_code)}`;
                          return (
                            <tr key={p.posting_id}>
                              <td className="px-4 py-2.5 font-mono text-text-primary">
                                {p.account_code}
                              </td>
                              <td className="px-4 py-2.5 text-text-secondary">
                                {p.account_type}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                                  amt > 0 ? 'text-sky-300' : 'text-apex-400'
                                }`}
                              >
                                {formatted}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
