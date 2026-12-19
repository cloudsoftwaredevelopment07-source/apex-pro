import DOMPurify from 'dompurify';

export function sanitizeHtml(dirtyHtml: string): string {
  return DOMPurify.sanitize(dirtyHtml, {
    USE_PROFILES: { html: true },
  });
}

export function isSafeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

export function normalizePlainText(input: string, maxLength?: number): string {
  const cleaned = input.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (typeof maxLength === 'number' && maxLength > 0) {
    return cleaned.slice(0, maxLength);
  }
  return cleaned;
}

export function formatUsernameHandle(username: string | null | undefined): string {
  const cleaned = username ? username.replace(/^@+/, '').trim().toLowerCase() : '';
  return cleaned ? `@${cleaned}` : '';
}
