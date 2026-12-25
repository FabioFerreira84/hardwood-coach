import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  installErrorTelemetry,
  resetTelemetryForTests,
  sendFeedback,
  trackEvent,
  trackFirstAction,
} from '../telemetry';

const ENDPOINT = 'https://example.supabase.co';
const API_KEY = 'test-key';

describe('telemetry', () => {
  beforeEach(() => {
    resetTelemetryForTests();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('skips sending in Node when no custom endpoint is provided', () => {
    const fetchMock = vi.fn().mockResolvedValue({});
    vi.stubGlobal('fetch', fetchMock);
    trackEvent('session_start', { test: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts expected unified payload to game_events with custom endpoint', () => {
    const fetchMock = vi.fn().mockResolvedValue({});
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('navigator', { maxTouchPoints: 5 });

    trackEvent('milestone', { milestone: 'playoffs_reached' }, { endpoint: ENDPOINT, apiKey: API_KEY });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${ENDPOINT}/rest/v1/game_events`);
    expect(init.method).toBe('POST');
    expect(init.headers.apikey).toBe(API_KEY);
    expect(init.headers.Authorization).toBe(`Bearer ${API_KEY}`);

    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      game_id: 'hardwood-coach',
      version: '1.1',
      device: 'mobile',
      event_name: 'milestone',
      meta: { milestone: 'playoffs_reached' },
    });
    expect(typeof body.session_id).toBe('string');
    expect(body.session_id.length).toBeGreaterThan(0);
    expect(['itch', 'iframe', 'web']).toContain(body.platform);
  });

  it('fires first_action only once per session', () => {
    const fetchMock = vi.fn().mockResolvedValue({});
    vi.stubGlobal('fetch', fetchMock);

    trackFirstAction('sim_round', { endpoint: ENDPOINT, apiKey: API_KEY });
    trackFirstAction('live_match', { endpoint: ENDPOINT, apiKey: API_KEY });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.event_name).toBe('first_action');
    expect(body.meta).toEqual({ action: 'sim_round' });
  });

  it('ignores empty feedback and posts trimmed feedback', () => {
    const fetchMock = vi.fn().mockResolvedValue({});
    vi.stubGlobal('fetch', fetchMock);

    sendFeedback('bug', '   ', { endpoint: ENDPOINT, apiKey: API_KEY });
    expect(fetchMock).not.toHaveBeenCalled();

    sendFeedback('bug', '  score bug  ', { endpoint: ENDPOINT, apiKey: API_KEY });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.event_name).toBe('feedback');
    expect(body.meta).toEqual({ category: 'bug', message: 'score bug' });
  });

  it('never throws when fetch rejects or throws synchronously', () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    expect(() => trackEvent('session_start', {}, { endpoint: ENDPOINT })).not.toThrow();

    vi.stubGlobal('fetch', vi.fn(() => { throw new Error('sync boom'); }));
    expect(() => trackEvent('session_start', {}, { endpoint: ENDPOINT })).not.toThrow();
  });

  it('installs deduplicated error listeners and removes them on cleanup', () => {
    const fetchMock = vi.fn().mockResolvedValue({});
    vi.stubGlobal('fetch', fetchMock);
    const listeners = new Map<string, Set<EventListener>>();
    const mockWin = {
      location: { hostname: 'itch.io' },
      self: {},
      top: {},
      addEventListener: vi.fn((type: string, fn: EventListener) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: EventListener) => {
        listeners.get(type)?.delete(fn);
      }),
    };
    vi.stubGlobal('window', mockWin);
    vi.stubGlobal('navigator', { maxTouchPoints: 0 });

    const cleanup = installErrorTelemetry({ endpoint: ENDPOINT, apiKey: API_KEY });
    const errEvent = { message: 'Boom', filename: 'app.js', lineno: 42 } as unknown as Event;
    listeners.get('error')?.forEach((fn) => fn(errEvent));
    listeners.get('error')?.forEach((fn) => fn(errEvent));

    const rejEvent = { reason: new Error('Rejected!') } as unknown as Event;
    listeners.get('unhandledrejection')?.forEach((fn) => fn(rejEvent));
    listeners.get('unhandledrejection')?.forEach((fn) => fn(rejEvent));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = JSON.parse(fetchMock.mock.calls[0][1].body);
    const second = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(first.event_name).toBe('client_error');
    expect(first.device).toBe('desktop');
    expect(first.meta.message).toBe('Boom');
    expect(second.meta.kind).toBe('unhandledrejection');

    cleanup();
    expect(mockWin.removeEventListener).toHaveBeenCalledTimes(2);
  });
});
