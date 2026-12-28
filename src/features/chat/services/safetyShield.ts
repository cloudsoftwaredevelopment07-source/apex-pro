export const FIXED_SAFETY_BANNER =
  'Por tu seguridad, APEX nunca solicita datos bancarios ni envía enlaces de cobro por chat.';

export interface MessageRiskReport {
  hasRisk: boolean;
  reasons: string[];
}

const RISK_PATTERNS: ReadonlyArray<{ regex: RegExp; reason: string }> = [
  {
    regex: /(https?:\/\/|www\.)/i,
    reason: 'Contiene un enlace externo',
  },
  {
    regex: /\b(wa\.me|whatsapp|telegram|t\.me)\b/i,
    reason: 'Menciona apps de mensajería externas',
  },
  {
    regex:
      /\b(cvv|c[oó]digo\s+de\s+seguridad|link\s+de\s+pago|soporte\s+apex|transferencia\s+directa)\b/i,
    reason: 'Menciona datos sensibles o cobros fuera de Pago Protegido',
  },
  {
    regex: /\+?[0-9][0-9\s\-]{7,}[0-9]/,
    reason: 'Parece incluir un número telefónico',
  },
];

export function inspectMessageRisk(body: string): MessageRiskReport {
  const trimmed = body.trim();
  if (!trimmed) {
    return { hasRisk: false, reasons: [] };
  }

  const reasons: string[] = [];
  for (const rule of RISK_PATTERNS) {
    if (rule.regex.test(trimmed)) {
      reasons.push(rule.reason);
    }
  }

  return {
    hasRisk: reasons.length > 0,
    reasons,
  };
}
