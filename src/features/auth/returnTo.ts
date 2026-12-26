const AUTH_RETURN_TO_KEY = 'apex_auth_return_to';

/**
 * Allows only relative same-origin paths starting with a single '/'
 * and never redirects back into /auth/* routes (prevents open redirects & loops).
 */
export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (!raw) return '/';
  const trimmed = raw.trim();
  if (!/^\/(?!\/)/.test(trimmed)) return '/';
  if (trimmed.startsWith('/auth')) return '/';
  return trimmed;
}

export function saveReturnTo(path: string): void {
  const safe = sanitizeReturnTo(path);
  try {
    sessionStorage.setItem(AUTH_RETURN_TO_KEY, safe);
  } catch {
    // Ignore storage unavailability (private browsing restrictions)
  }
}

export function peekReturnTo(): string | null {
  try {
    const raw = sessionStorage.getItem(AUTH_RETURN_TO_KEY);
    return raw ? sanitizeReturnTo(raw) : null;
  } catch {
    return null;
  }
}

export function consumeReturnTo(): string {
  try {
    const raw = sessionStorage.getItem(AUTH_RETURN_TO_KEY);
    sessionStorage.removeItem(AUTH_RETURN_TO_KEY);
    return sanitizeReturnTo(raw);
  } catch {
    return '/';
  }
}
