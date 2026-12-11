// Runs the port against the pinned official SDK. It runs only when MOONMOSS_FRAMEBRIAR_SDK names a
// verified package, which the Vite plugin checks. The transport is a synthetic in-memory service
// with synthetic tokens. Global fetch is a trap, so nothing has an outbound route.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sdk } from 'virtual:moonmoss-playtest-sdk';
import {
  createFramebriarPort, PlaytestFeedbackError, REMOVED_TOKEN_TEXT,
  type FramebriarBinding, type FramebriarSdk, type PlaytestFeedbackPort, type SdkSend,
} from '../../src/feedback/framebriar';
import { synthetic } from './fake-sdk';

const ORIGIN = 'http://127.0.0.1:5175';
const GAME_A: FramebriarBinding = Object.freeze({ gameId: 'synthetic-smoke', origins: Object.freeze([ORIGIN]) });
const GAME_B: FramebriarBinding = Object.freeze({ gameId: 'synthetic-other', origins: Object.freeze([ORIGIN]) });
const HOUR = 3600000;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
const codeOf = async (work: Promise<unknown>) => {
  try { await work; } catch (e) { expect(e).toBeInstanceOf(PlaytestFeedbackError); return (e as PlaytestFeedbackError).code; }
  throw new Error('expected rejection');
};

// 'expired-invite': the service answers 401 for an expired invitation; 'denied': 403.
type Mode = 'ok' | 'denied' | 'expired-invite' | 'offline' | 'wrong-game' | 'short-enrollment';

/** An in-memory stand-in for the access service. Everything it issues is synthetic. */
function syntheticService(clock: () => number) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  let mode: Mode = 'ok';
  let family: { refreshToken: string; refreshExpiresAt: string; gameId: string } | null = null;
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname.replace(/^.*\/v1\//, '/v1/');
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ path, body });
    if (mode === 'offline') throw new TypeError('Failed to fetch');
    if (mode === 'denied') return new Response(null, { status: 403 });
    if (mode === 'expired-invite' && path === '/v1/access/redeem') return new Response(null, { status: 401 });
    if (path === '/v1/access/redeem') {
      const gameId = mode === 'wrong-game' ? 'another-game' : String(body.gameId);
      family = {
        gameId, refreshToken: synthetic('refresh'),
        refreshExpiresAt: iso(clock() + (mode === 'short-enrollment' ? 2 * HOUR : 30 * DAY)),
      };
      return json({ v: 1, scopeVersion: 2, gameId, token: synthetic('upload'), expiresAt: iso(clock() + HOUR), ...family });
    }
    if (path === '/v1/access/refresh' && family && body.refreshToken === family.refreshToken) {
      return json({ v: 1, scopeVersion: 2, token: synthetic('upload'), expiresAt: iso(clock() + HOUR), ...family });
    }
    if (path === '/v1/access/disconnect') return json({ v: 1, disconnected: true });
    return new Response(null, { status: 401 });
  }) as typeof fetch;
  // Delivery: needs a live upload token, acknowledges with the report's own ID and game.
  const delivered: string[] = [];
  let deliver: 'ack' | 'network' | 'wrong-game-ack' = 'ack';
  const send = vi.fn<SdkSend>(async ({ report, getToken }) => {
    const r = report as { id: string; gameId: string };
    if (deliver === 'network') throw Object.assign(new Error('offline'), { code: 'network' });
    const token = await getToken();
    if (token !== synthetic('upload')) throw Object.assign(new Error('no access'), { code: 'access-required' });
    delivered.push(r.id);
    return { id: r.id, gameId: deliver === 'wrong-game-ack' ? 'another-game' : r.gameId, status: 'ready' };
  });
  return {
    calls, delivered, fetchImpl, send,
    setMode(next: Mode) { mode = next; },
    setDelivery(next: typeof deliver) { deliver = next; },
  };
}

describe.skipIf(sdk === null)('pinned official SDK through the port', () => {
  const real = sdk as FramebriarSdk;
  let t: number;
  let indexedDB: IDBFactory;
  let service: ReturnType<typeof syntheticService>;
  let trap: ReturnType<typeof vi.fn>;
  const ports: PlaytestFeedbackPort[] = [];
  const open = (binding: FramebriarBinding | null = GAME_A) => {
    const port = createFramebriarPort({
      sdk: real, binding, buildSha: 'abc1234', origin: ORIGIN, now: () => t, indexedDB,
      transport: { fetchImpl: service.fetchImpl, send: service.send }, events: new EventTarget(),
    });
    ports.push(port);
    return port;
  };
  const settled = async (port: PlaytestFeedbackPort, check: (s: ReturnType<PlaytestFeedbackPort['status']>) => boolean) =>
    vi.waitFor(() => { if (!check(port.status())) throw new Error(JSON.stringify(port.status())); }, { timeout: 4000 });

  beforeEach(() => {
    t = Date.parse('2026-12-10T12:00:00Z');
    indexedDB = new IDBFactory();
    service = syntheticService(() => t);
    trap = vi.fn(async () => { throw new Error('outbound fetch attempted'); });
    vi.stubGlobal('fetch', trap);
  });
  afterEach(() => {
    for (const port of ports.splice(0)) port.dispose();
    expect(trap).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('export-only with no binding: no access, no requests, token-free local note', async () => {
    const port = open(null);
    const token = synthetic('invite');
    const file = await port.exportNote(`The moth froze. My code was ${token}`);
    const report = JSON.parse(await file.blob.text()) as Record<string, unknown>;
    expect(file.name).toBe(`moonmoss-garden-${String(report.id)}.json`);
    expect(report).toMatchObject({ v: 1, gameId: 'moonmoss-garden', media: null, notes: `The moth froze. My code was ${REMOVED_TOKEN_TEXT}` });
    expect(JSON.stringify(report)).not.toMatch(/SYNTHETIC|enrollment|token/i);
    expect(port.status().connectAvailable).toBe(false);
    expect(service.calls).toEqual([]);
  });

  it('starts opted out and makes no request until an explicit connect', async () => {
    const port = open();
    await settled(port, (s) => s.connectAvailable && !s.busy);
    expect(port.status()).toMatchObject({ connected: false, enrolled: false, notice: null, queued: 0 });
    expect(await codeOf(port.send('hello', null))).toBe('not-enrolled');
    expect(await codeOf(port.connect('too-short'))).toBe('invalid-invitation');
    expect(service.calls).toEqual([]);
  });

  it.each([
    ['expired invitation (401)', 'expired-invite'],
    ['denied invitation (403)', 'denied'],
  ] as const)('%s is not enrollment', async (_label, mode) => {
    const port = open();
    service.setMode(mode);
    expect(await codeOf(port.connect(synthetic('invite')))).toBe('denied');
    expect(port.status()).toMatchObject({ connected: false, enrolled: false, notice: 'access-required' });
    expect(service.calls.map((c) => c.path)).toEqual(['/v1/access/redeem']);
  });

  it('a wrong-game reply is rejected and grants nothing', async () => {
    const port = open();
    service.setMode('wrong-game');
    expect(await codeOf(port.connect(synthetic('invite')))).toBe('rejected');
    expect(port.status()).toMatchObject({ connected: false, enrolled: false, notice: 'enrollment-response-rejected' });
    expect(await codeOf(port.send('hello', null))).toBe('not-enrolled');
  });

  it('connects, saves locally, then reports a matching receipt separately', async () => {
    const port = open();
    const received = vi.fn();
    port.onReceived(received);
    await port.connect(synthetic('invite'));
    expect(port.status()).toMatchObject({ connected: true, enrolled: true, notice: null });
    expect(service.calls[0].body).toMatchObject({ gameId: 'synthetic-smoke', scopeVersion: 2 });
    await port.send(`Pond tile flickers ${synthetic('upload')}`, new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
    await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(1), { timeout: 4000 });
    const [{ report }] = service.send.mock.calls[0];
    expect(received).toHaveBeenCalledWith((report as { id: string }).id);
    expect(report).toMatchObject({ gameId: 'synthetic-smoke', buildSha: 'abc1234', notes: `Pond tile flickers ${REMOVED_TOKEN_TEXT}` });
    expect(JSON.stringify(report)).not.toMatch(/SYNTHETIC|enrollment/);
    expect(report).not.toHaveProperty('diagnostics');
    await settled(port, (s) => s.queued === 0);
  });

  it('an acknowledgement for another game is not a receipt', async () => {
    const port = open();
    const received = vi.fn();
    port.onReceived(received);
    await port.connect(synthetic('invite'));
    service.setDelivery('wrong-game-ack');
    await port.send('note', null);
    await vi.waitFor(() => expect(service.send).toHaveBeenCalled(), { timeout: 4000 });
    await settled(port, (s) => s.queued === 1);
    expect(received).not.toHaveBeenCalled();
  });

  it('offline: keeps enrollment, saves on this device, never claims sent', async () => {
    const events = new EventTarget();
    const port = createFramebriarPort({
      sdk: real, binding: GAME_A, buildSha: null, origin: ORIGIN, now: () => t, indexedDB, events,
      transport: { fetchImpl: service.fetchImpl, send: service.send },
    });
    ports.push(port);
    const received = vi.fn();
    port.onReceived(received);
    await port.connect(synthetic('invite'));
    service.setMode('offline');
    service.setDelivery('network');
    events.dispatchEvent(new Event('pagehide'));
    events.dispatchEvent(new Event('pageshow'));
    await settled(port, (s) => !s.connected && s.enrolled && !s.busy);
    expect(port.status()).toMatchObject({ connected: false, expired: false, enrolled: true });
    await port.send('Saved while offline', null);
    await settled(port, (s) => s.queued === 1);
    expect(received).not.toHaveBeenCalled();
    expect(service.delivered).toEqual([]);
  });

  it('expired enrollment shows a persistent notice and still saves locally', async () => {
    service.setMode('short-enrollment');
    const first = open();
    await first.connect(synthetic('invite'));
    first.dispose();
    t += 3 * HOUR; // the app relaunches after the enrollment deadline
    const port = open();
    await settled(port, (s) => s.expired);
    expect(port.status()).toMatchObject({ connected: false, expired: true, enrolled: true, notice: 'expired' });
    expect(service.calls.map((c) => c.path)).toEqual(['/v1/access/redeem']); // no refresh after the deadline
    await port.send('After expiry', null);
    await settled(port, (s) => s.queued === 1);
    expect(service.delivered).toEqual([]);
  });

  it('isolates games sharing an origin', async () => {
    const a = open(GAME_A);
    await a.connect(synthetic('invite'));
    await a.send('game A note', null);
    const b = open(GAME_B);
    await settled(b, (s) => s.connectAvailable && !s.busy);
    expect(b.status()).toMatchObject({ connected: false, enrolled: false, queued: 0 });
    expect(await codeOf(b.send('game B note', null))).toBe('not-enrolled');
  });

  it('disconnect forgets locally and asks the service to revoke', async () => {
    const port = open();
    await port.connect(synthetic('invite'));
    await port.disconnect();
    expect(port.status()).toMatchObject({ connected: false, enrolled: false, notice: null });
    expect(service.calls.map((c) => c.path)).toEqual(['/v1/access/redeem', '/v1/access/disconnect']);
    expect(await codeOf(port.send('after disconnect', null))).toBe('not-enrolled');
  });
});
