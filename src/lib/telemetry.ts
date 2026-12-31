import type { TelemetryEventInput, TelemetryEventType } from './database.types';
import { getSupabaseRpcKeepaliveConfig, supabase } from './supabase';

const SESSION_STORAGE_KEY = 'apex_telemetry_session_id';
const GUEST_WEIGHTS_KEY = 'apex_guest_cat_weights';
const FLUSH_INTERVAL_MS = 12_000;
const FLUSH_BATCH_SIZE = 12;
const MAX_SERVER_BATCH = 50;
const MAX_QUEUE_SIZE = 200;

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const SLUG_REGEX = /^[a-z0-9-]+$/;

const EVENT_WEIGHTS: Record<TelemetryEventType, number> = {
  impression: 0.1,
  dwell: 1.0,
  detail_view: 2.0,
  like: 4.0,
  chat_start: 7.0,
  offer: 9.0,
  purchase: 10.0,
  quick_skip: -0.5,
};

let memorySessionId: string | null = null;
let memoryGuestWeights: Record<string, number> = {};
let currentAccessToken: string | null = null;
let eventQueue: TelemetryEventInput[] = [];
let flushTimerId: number | null = null;
let isFlushing = false;

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getTelemetrySessionId(): string {
  if (memorySessionId && memorySessionId.length >= 8 && memorySessionId.length <= 64) {
    return memorySessionId;
  }

  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && existing.length >= 8 && existing.length <= 64) {
      memorySessionId = existing;
      return existing;
    }
    const created = generateSessionId();
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    memorySessionId = created;
    return created;
  } catch {
    const fallback = generateSessionId();
    memorySessionId = fallback;
    return fallback;
  }
}

function sanitizeWeights(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const clean: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!SLUG_REGEX.test(key)) continue;
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      clean[key] = Math.min(Math.round(num * 100) / 100, 500);
    }
  }
  return clean;
}

export function getGuestCategoryWeights(): Record<string, number> {
  try {
    const stored = window.sessionStorage.getItem(GUEST_WEIGHTS_KEY);
    if (!stored) return { ...memoryGuestWeights };
    const parsed: unknown = JSON.parse(stored);
    const clean = sanitizeWeights(parsed);
    memoryGuestWeights = clean;
    return { ...clean };
  } catch {
    return { ...memoryGuestWeights };
  }
}

function updateGuestCategoryWeight(
  categorySlug: string | null | undefined,
  eventType: TelemetryEventType,
): void {
  if (!categorySlug) return;
  const slug = categorySlug.trim().toLowerCase();
  if (!SLUG_REGEX.test(slug)) return;

  const weight = EVENT_WEIGHTS[eventType] ?? 0;
  if (weight === 0) return;

  const current = getGuestCategoryWeights();
  const nextVal = Math.min(Math.max((current[slug] ?? 0) + weight, 0), 500);
  if (nextVal > 0) {
    current[slug] = Math.round(nextVal * 100) / 100;
  } else {
    delete current[slug];
  }

  memoryGuestWeights = current;
  try {
    window.sessionStorage.setItem(GUEST_WEIGHTS_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors (private browsing / quota)
  }
}

export function setTelemetryAccessToken(token: string | null): void {
  currentAccessToken = token;
}

function clearFlushTimer(): void {
  if (flushTimerId !== null) {
    window.clearTimeout(flushTimerId);
    flushTimerId = null;
  }
}

function scheduleFlush(): void {
  if (flushTimerId !== null || typeof window === 'undefined') return;
  flushTimerId = window.setTimeout(() => {
    flushTimerId = null;
    void flushTelemetry('rpc');
  }, FLUSH_INTERVAL_MS);
}

export interface TrackEventParams {
  productId: string;
  eventType: TelemetryEventType;
  categorySlug?: string | null;
  dwellMs?: number | null;
}

export function trackEvent({
  productId,
  eventType,
  categorySlug,
  dwellMs,
}: TrackEventParams): void {
  if (typeof window === 'undefined') return;
  if (!UUID_REGEX.test(productId)) return;

  updateGuestCategoryWeight(categorySlug, eventType);

  const normalizedDwell =
    typeof dwellMs === 'number' && Number.isFinite(dwellMs)
      ? Math.min(Math.max(Math.round(dwellMs), 0), 600_000)
      : null;

  const event: TelemetryEventInput = {
    product_id: productId,
    event_type: eventType,
    ...(normalizedDwell !== null ? { dwell_ms: normalizedDwell } : {}),
  };

  if (eventQueue.length >= MAX_QUEUE_SIZE) {
    eventQueue.shift();
  }
  eventQueue.push(event);

  if (eventQueue.length >= FLUSH_BATCH_SIZE) {
    clearFlushTimer();
    void flushTelemetry('rpc');
  } else {
    scheduleFlush();
  }
}

function sendBatchKeepalive(sessionId: string, batch: TelemetryEventInput[]): void {
  const config = getSupabaseRpcKeepaliveConfig();
  if (!config || batch.length === 0) return;

  const authToken = currentAccessToken ?? config.anonKey;
  try {
    void fetch(`${config.rpcBaseUrl}/ingest_user_events_batch`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_session_id: sessionId,
        p_events: batch,
      }),
    }).catch(() => {
      // Telemetry failures must never disrupt navigation or UX
    });
  } catch {
    // Ignore synchronous fetch restrictions
  }
}

export function flushTelemetry(mode: 'rpc' | 'keepalive' = 'rpc'): void {
  if (eventQueue.length === 0) {
    clearFlushTimer();
    return;
  }

  const sessionId = getTelemetrySessionId();

  if (mode === 'keepalive') {
    clearFlushTimer();
    while (eventQueue.length > 0) {
      const batch = eventQueue.splice(0, MAX_SERVER_BATCH);
      sendBatchKeepalive(sessionId, batch);
    }
    return;
  }

  if (isFlushing || !supabase) return;

  clearFlushTimer();
  const batch = eventQueue.splice(0, MAX_SERVER_BATCH);
  if (batch.length === 0) return;

  isFlushing = true;
  void Promise.resolve(
    supabase.rpc('ingest_user_events_batch', {
      p_session_id: sessionId,
      p_events: batch,
    }),
  )
    .then(({ error }) => {
      if (error && import.meta.env.DEV) {
        console.debug('[APEX Telemetry] batch skipped:', error.message);
      }
    })
    .catch(() => {
      // Silent failure: telemetry must not interrupt UX
    })
    .finally(() => {
      isFlushing = false;
      if (eventQueue.length >= FLUSH_BATCH_SIZE) {
        void flushTelemetry('rpc');
      } else if (eventQueue.length > 0) {
        scheduleFlush();
      }
    });
}

export function initTelemetryLifecycle(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  // Only visibilitychange + pagehide (never unload/beforeunload) to preserve bfcache
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      flushTelemetry('keepalive');
    }
  };

  const handlePageHide = () => {
    flushTelemetry('keepalive');
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);

  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('pagehide', handlePageHide);
    clearFlushTimer();
  };
}
