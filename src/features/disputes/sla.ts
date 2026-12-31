import type {
  DisputeReason,
  DisputeResolution,
  DisputeStatus,
} from '../../lib/database.types';

export const DISPUTE_REASONS: readonly DisputeReason[] = [
  'not_received',
  'damaged',
  'not_as_described',
  'wrong_item',
  'other',
];

export const DISPUTE_REASON_LABELS: Record<DisputeReason, string> = {
  not_received: 'Artículo no recibido',
  damaged: 'Llegó dañado',
  not_as_described: 'No coincide con lo publicado',
  wrong_item: 'Artículo incorrecto',
  other: 'Otro',
};

export const DISPUTE_STATUS_META: Record<
  DisputeStatus,
  { label: string; badgeClass: string }
> = {
  open: {
    label: 'Abierta',
    badgeClass: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  },
  under_review: {
    label: 'En revisión',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  resolved: {
    label: 'Resuelta',
    badgeClass: 'border-apex-500/40 bg-apex-500/15 text-apex-400',
  },
};

export const DISPUTE_RESOLUTION_LABELS: Record<DisputeResolution, string> = {
  release_to_seller: 'Fondos liberados al vendedor',
  refund_buyer: 'Reembolso 100 % al comprador',
  partial_refund: 'Reembolso parcial acordado',
};

export interface SlaCountdown {
  label: string;
  isOverdue: boolean;
  isUrgent: boolean;
}

export function formatSlaRemaining(slaDueAt: string, nowMs: number): SlaCountdown {
  const dueMs = Date.parse(slaDueAt);
  if (!Number.isFinite(dueMs)) {
    return { label: 'SLA pendiente', isOverdue: false, isUrgent: false };
  }

  const diffMs = dueMs - nowMs;
  if (diffMs <= 0) {
    const overdueMin = Math.max(1, Math.floor(Math.abs(diffMs) / 60_000));
    const hours = Math.floor(overdueMin / 60);
    const mins = overdueMin % 60;
    return {
      label: hours > 0 ? `SLA vencido (+${hours}h ${mins}m)` : `SLA vencido (+${mins}m)`,
      isOverdue: true,
      isUrgent: true,
    };
  }

  const totalMin = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  const isUrgent = hours < 8;

  return {
    label: hours > 0 ? `SLA: ${hours}h ${mins}m` : `SLA: ${mins}m`,
    isOverdue: false,
    isUrgent,
  };
}
