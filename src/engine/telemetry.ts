const GAME_ID = 'hardwood-coach';
const GAME_VERSION = '1.1';
const DEFAULT_URL = 'https://erciivvuezroikacpjuy.supabase.co';
const DEFAULT_KEY = 'sb_publishable_vjWG3ff75cbWmgExiSCCqQ_-BPmJhzx';

export interface TelemetryOptions {
  endpoint?: string;
  apiKey?: string;
}

const env =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env) ||
  {};
const DEFAULT_ENDPOINT = (env.VITE_SUPABASE_URL || DEFAULT_URL).replace(/\/$/, '');
const DEFAULT_API_KEY = env.VITE_SUPABASE_ANON_KEY || DEFAULT_KEY;

let sessionId: string | null = null;
let firstActionSent = false;
const seenErrors = new Set<string>();

function getSessionId(): string {
  if (sessionId) return sessionId;
  try {
    sessionId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  } catch {
    sessionId = `s-${Date.now().toString(36)}`;
  }
  return sessionId;
}

function isLocalOrNode(): boolean {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return true;
  const host = window.location?.hostname ?? '';
  return host === '' || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function detectDevice(): 'mobile' | 'desktop' {
  if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) return 'mobile';
  return 'desktop';
}

function detectPlatform(): 'itch' | 'iframe' | 'web' {
  try {
    const host = window.location?.hostname ?? '';
    const ref = typeof document !== 'undefined' ? document.referrer ?? '' : '';
    if (host.includes('itch') || ref.includes('itch.io')) return 'itch';
    if (window.self !== window.top) return 'iframe';
  } catch {
    return 'iframe';
  }
  return 'web';
}

export function trackEvent(
  eventName: string,
  meta: Record<string, unknown> = {},
  opts?: TelemetryOptions,
): void {
  try {
    const hasCustom = Boolean(opts?.endpoint);
    if (!hasCustom && isLocalOrNode()) return;
    if (typeof fetch !== 'function') return;
    const baseUrl = (opts?.endpoint || DEFAULT_ENDPOINT).replace(/\/$/, '');
    const apiKey = opts?.apiKey || DEFAULT_API_KEY;
    const payload = {
      game_id: GAME_ID,
      version: GAME_VERSION,
      session_id: getSessionId(),
      platform: typeof window === 'undefined' ? 'web' : detectPlatform(),
      device: detectDevice(),
      event_name: eventName,
      meta,
    };
    Promise.resolve(
      fetch(`${baseUrl}/rest/v1/game_events`, {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          apikey: apiKey,
          Authorization: `Bearer ${apiKey}`,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(payload),
      }),
    ).catch(() => {});
  } catch {
    // Telemetry must never throw
  }
}

export function trackFirstAction(action: string, opts?: TelemetryOptions): void {
  if (firstActionSent) return;
  firstActionSent = true;
  trackEvent('first_action', { action }, opts);
}

export function sendFeedback(
  category: string,
  message: string,
  opts?: TelemetryOptions,
): void {
  const trimmed = message.trim();
  if (!trimmed) return;
  trackEvent('feedback', { category, message: trimmed.slice(0, 1000) }, opts);
}

export function installErrorTelemetry(opts?: TelemetryOptions): () => void {
  if (typeof window === 'undefined') return () => {};
  const report = (key: string, meta: Record<string, unknown>) => {
    if (seenErrors.has(key) || seenErrors.size >= 50) return;
    seenErrors.add(key);
    trackEvent('client_error', meta, opts);
  };
  const onError = (ev: ErrorEvent) => {
    const message = String(ev.message || ev.error?.message || 'Unknown error').slice(0, 300);
    const key = `err:${message}:${ev.filename || ''}:${ev.lineno || 0}`;
    report(key, { message, source: ev.filename || '', lineno: ev.lineno || 0 });
  };
  const onRejection = (ev: PromiseRejectionEvent) => {
    const reason = ev.reason;
    const message = String(
      reason instanceof Error ? reason.message : reason ?? 'Unhandled rejection',
    ).slice(0, 300);
    report(`rej:${message}`, { message, kind: 'unhandledrejection' });
  };
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}

export function resetTelemetryForTests(): void {
  sessionId = null;
  firstActionSent = false;
  seenErrors.clear();
}
