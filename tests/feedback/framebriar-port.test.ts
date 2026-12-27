import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFramebriarPort, createPlaytestFeedbackPort, hasMeaningfulNotes, PlaytestFeedbackError, REMOVED_TOKEN_TEXT, stripCredentialShapes,
  type FramebriarBinding, type FramebriarTransport,
} from '../../src/feedback/framebriar';
import { APPROVED_FRAMEBRIAR_BINDING } from '../../src/feedback/framebriar-binding';
import { createFakeSdk, synthetic } from './fake-sdk';
const FIXTURE: FramebriarBinding = Object.freeze({ gameId: 'synthetic-smoke', origins: Object.freeze(['http://127.0.0.1:5175']) });
const ORIGIN = 'http://127.0.0.1:5175';
const mockTransport = (): FramebriarTransport => ({
  fetchImpl: vi.fn(async () => { throw new Error('unexpected fetch'); }) as unknown as typeof fetch,
  send: vi.fn(async () => { throw Object.assign(new Error('offline'), { code: 'network' }); }),
});
const flush = () => new Promise((r) => setTimeout(r, 0));
const codeOf = async (work: Promise<unknown>) => {
  try { await work; } catch (e) { expect(e).toBeInstanceOf(PlaytestFeedbackError); return (e as PlaytestFeedbackError).code; }
  throw new Error('expected rejection');
};

afterEach(() => { vi.restoreAllMocks(); });

describe('build selection', () => {
  it('has no approved live binding yet', () => {
    expect(APPROVED_FRAMEBRIAR_BINDING).toBeNull();
  });

  it('public/default builds get no port', () => {
    if (__MOONMOSS_PRIVATE_FEEDBACK__) return; // the private suite covers pinned builds
    expect(createPlaytestFeedbackPort()).toBeNull();
  });
});

describe('credential-shaped notes', () => {
  it('removes standalone 43-character base64url tokens only', () => {
    const token = synthetic('invite');
    expect(token).toHaveLength(43);
    expect(stripCredentialShapes(`code ${token}, then (${token})`)).toBe(`code ${REMOVED_TOKEN_TEXT}, then (${REMOVED_TOKEN_TEXT})`);
    // Longer/shorter runs aren't the exact shape; ordinary words are untouched.
    expect(stripCredentialShapes(`${token}x`)).toBe(`${token}x`);
    expect(stripCredentialShapes(token.slice(1))).toBe(token.slice(1));
    expect(stripCredentialShapes('The moth liked the pond')).toBe('The moth liked the pond');
    expect(hasMeaningfulNotes(` ${token}\n`)).toBe(false);
    expect(hasMeaningfulNotes(`[note] ${token}`)).toBe(true);
    expect(hasMeaningfulNotes(`${token}x`)).toBe(true);
  });
});

describe('export-only (no approved binding)', () => {
  it('never constructs access or an outbox and exports a local note', async () => {
    const sdk = createFakeSdk();
    const port = createFramebriarPort({ sdk, binding: null, buildSha: null, origin: ORIGIN });
    expect(sdk.calls).toEqual([]);
    expect(port.status()).toEqual({ connectAvailable: false, connected: false, expired: false, enrolled: false, notice: null, busy: false, queued: 0, held: 0 });
    expect(await codeOf(port.connect(synthetic('invite')))).toBe('unavailable');
    expect(await codeOf(port.send('hello', null))).toBe('unavailable');
    const token = synthetic('upload');
    const file = await port.exportNote(`moth stuck ${token}`);
    expect(file.name).toMatch(/^moonmoss-garden-.+\.json$/);
    const text = await file.blob.text();
    expect(text).not.toContain(token);
    expect(sdk.prepared[0]).toMatchObject({ blob: null, notes: `moth stuck ${REMOVED_TOKEN_TEXT}` });
    expect(sdk.prepared[0].captureContext).toEqual({ gameId: 'moonmoss-garden', buildSha: null, scene: 'playtest', platform: 'web', input: 'unknown', capturedAt: expect.any(String) });
    expect(await codeOf(port.exportNote(`  ${token} `))).toBe('invalid-input');
    expect(await codeOf(port.exportNote(`${token}\n\t${token}`))).toBe('invalid-input');
    expect(sdk.prepared).toHaveLength(1);
  });

  it('refuses a fixture binding without mock transport', () => {
    expect(() => createFramebriarPort({ sdk: createFakeSdk(), binding: FIXTURE, buildSha: null, origin: ORIGIN })).toThrow(/mock transport/);
  });

  it('refuses a malformed mock transport before any SDK factory runs', () => {
    const fn = async () => { throw new Error('unused'); };
    const malformed = [
      {}, { fetchImpl: fn }, { send: fn }, { fetchImpl: 'fetch', send: fn }, { fetchImpl: fn, send: null }, null,
    ] as unknown as FramebriarTransport[];
    for (const transport of malformed) {
      const sdk = createFakeSdk();
      expect(() => createFramebriarPort({ sdk, binding: FIXTURE, buildSha: null, origin: ORIGIN, transport }), JSON.stringify(transport)).toThrow(/mock transport/);
      expect(sdk.calls).toEqual([]);
    }
  });

  it('fails closed on an origin the binding does not authorize', () => {
    for (const origin of ['http://localhost:5175', 'https://example.test', undefined, 'null']) {
      const sdk = createFakeSdk();
      const port = createFramebriarPort({ sdk, binding: FIXTURE, buildSha: null, origin, transport: mockTransport() });
      expect(sdk.calls).toEqual([]);
      expect(port.status()).toMatchObject({ connectAvailable: false, notice: 'unsupported-origin' });
    }
  });
});

describe('fixture binding with mock transport', () => {
  const open = (events: EventTarget | null = null) => {
    const sdk = createFakeSdk();
    const transport = mockTransport();
    const port = createFramebriarPort({ sdk, binding: FIXTURE, buildSha: 'abc1234', origin: ORIGIN, transport, events });
    return { sdk, port, transport };
  };

  it('passes only game scope, origin and the injected transport to the SDK', () => {
    const { sdk, transport } = open();
    expect(sdk.accessOptions[0]).toMatchObject({ gameId: 'synthetic-smoke', buildSha: 'abc1234', origin: ORIGIN, fetchImpl: transport.fetchImpl });
    expect(sdk.accessOptions[0]).not.toHaveProperty('endpoint');
    expect(sdk.outboxOptions[0]).toMatchObject({ gameId: 'synthetic-smoke', endpoint: 'https://service.invalid/api', send: transport.send });
    expect(sdk.outboxOptions[0]).not.toHaveProperty('telemetry');
    expect(sdk.calls).toEqual(['createPlaytestAccess', 'createDurableFeedback', 'access.start', 'outbox.start']);
  });

  it('starts opted out: no capture, no send', async () => {
    const { port } = open();
    expect(port.status()).toMatchObject({ connectAvailable: true, connected: false, enrolled: false });
    expect(await codeOf(port.send('hello', null))).toBe('not-enrolled');
  });

  it('validates invitations locally and maps failures to closed codes', async () => {
    const { sdk, port } = open();
    expect(await codeOf(port.connect('not a code'))).toBe('invalid-invitation');
    expect(sdk.calls).not.toContain('access.connect');
    sdk.connectResult = () => ({ ok: false, view: { state: 'enrollment-response-rejected', notice: 'enrollment-response-rejected' } });
    expect(await codeOf(port.connect(synthetic('wrong-game')))).toBe('rejected');
    expect(port.status().notice).toBe('enrollment-response-rejected');
    sdk.connectResult = () => ({ ok: false, view: { state: 'access-required', notice: 'access-required' } });
    expect(await codeOf(port.connect(synthetic('denied')))).toBe('denied');
    sdk.connectResult = () => ({ ok: false, view: { state: 'connection-uncertain', notice: 'connection-uncertain' } });
    expect(await codeOf(port.connect(synthetic('offline')))).toBe('uncertain');
    sdk.connectResult = () => Promise.reject(new Error(`boom ${synthetic('leak')}`));
    const error = (await port.connect(` ${synthetic('leak')} `).catch((e: unknown) => e)) as Error;
    expect(String(error.message)).not.toContain('SYNTHETIC');
  });

  it('connects explicitly, then saves locally with stripped notes and no diagnostics', async () => {
    const { sdk, port } = open();
    const seen = vi.fn();
    port.subscribe(seen);
    await port.connect(` ${synthetic('invite')}\n`);
    expect(port.status()).toMatchObject({ connected: true, enrolled: true });
    expect(seen).toHaveBeenCalled();
    const token = synthetic('refresh');
    await port.send(`stuck after ${token}`, null);
    expect(sdk.enqueued[0]).toMatchObject({ enrollmentRef: 'local-ref-1', includeDiagnostics: false });
    expect(JSON.stringify(sdk.enqueued[0].report)).not.toContain(token);
    expect(port.status().queued).toBe(1);
  });

  it('expired or offline enrollment still saves locally and reports truthfully', async () => {
    const { sdk, port } = open();
    sdk.setView({ state: 'expired', connected: false, canCapture: true, notice: 'expired' });
    expect(port.status()).toMatchObject({ connected: false, expired: true, enrolled: true, notice: 'expired' });
    await port.send('after expiry', null);
    sdk.setView({ state: 'offline', connected: false, canCapture: true, notice: null });
    expect(port.status()).toMatchObject({ connected: false, expired: false, enrolled: true, notice: null });
    await port.send('while offline', null);
    expect(sdk.enqueued).toHaveLength(2);
  });

  it('validates photos and text-only notes', async () => {
    const { sdk, port } = open();
    sdk.setView({ state: 'connected', connected: true, canCapture: true });
    expect(await codeOf(port.send('  ', null))).toBe('invalid-input');
    expect(await codeOf(port.send('x', new Blob(['x'], { type: 'image/jpeg' })))).toBe('invalid-input');
    expect(await codeOf(port.send('x', new Blob([], { type: 'image/png' })))).toBe('invalid-input');
    await port.send('', new Blob(['png'], { type: 'image/png' }));
    expect(sdk.prepared.at(-1)?.blob?.type).toBe('image/png');
    // Credentials alone are not a note; with a reviewed PNG they are just removed.
    const token = synthetic('only');
    const before = sdk.prepared.length;
    expect(await codeOf(port.send(` ${token}\n${token} `, null))).toBe('invalid-input');
    expect(sdk.prepared).toHaveLength(before);
    await port.send(` ${token} `, new Blob(['png'], { type: 'image/png' }));
    expect(sdk.prepared.at(-1)?.notes).toBe(` ${REMOVED_TOKEN_TEXT} `);
    await port.send(`pond ${token}`, null);
    expect(sdk.prepared.at(-1)?.notes).toBe(`pond ${REMOVED_TOKEN_TEXT}`);
  });

  it('maps storage errors without leaking them and retries an uncertain save by the same report', async () => {
    const { sdk, port } = open();
    sdk.setView({ state: 'connected', connected: true, canCapture: true });
    sdk.enqueueError = Object.assign(new Error(`disk ${synthetic('secret')}`), { code: 'storage-uncertain', stage: 'uncertain' });
    const error = (await port.send('note', null).catch((e: unknown) => e)) as PlaytestFeedbackError;
    expect(error.code).toBe('storage-uncertain');
    expect(JSON.stringify({ ...error, message: error.message })).not.toContain('SYNTHETIC');
    sdk.enqueueError = null;
    await port.send('note', null);
    expect(sdk.prepared).toHaveLength(1);
    sdk.enqueueError = Object.assign(new Error('full'), { code: 'storage-full' });
    expect(await codeOf(port.send('next', null))).toBe('storage-full');
    sdk.enqueueError = Object.assign(new Error('moved'), { code: 'enrollment-changed' });
    expect(await codeOf(port.send('next', null))).toBe('enrollment-changed');
    sdk.enqueueError = null;
    await port.send('next', null);
    expect(sdk.prepared).toHaveLength(3); // the enrollment-changed object was not reused
    sdk.enqueueError = new Error('weird');
    expect(await codeOf(port.send('other', null))).toBe('storage');
  });

  it('emits receipts for this game only', () => {
    const { sdk, port } = open();
    const received = vi.fn();
    port.onReceived(received);
    sdk.receipt({ id: 'r1', gameId: 'synthetic-smoke', status: 'ready' });
    sdk.receipt({ id: 'r2', gameId: 'other-game', status: 'ready' });
    expect(received.mock.calls).toEqual([['r1']]);
  });

  it('stops on pagehide, restarts on pageshow and disposes for good', async () => {
    const events = new EventTarget();
    const { sdk, port } = open(events);
    events.dispatchEvent(new Event('pagehide'));
    events.dispatchEvent(new Event('pagehide'));
    events.dispatchEvent(new Event('pageshow'));
    await flush();
    expect(sdk.calls.slice(4)).toEqual(['outbox.stop', 'access.stop', 'access.start', 'outbox.start']);
    port.dispose();
    expect(sdk.calls).toContain('access.dispose');
    expect(port.status()).toMatchObject({ connectAvailable: false, enrolled: false });
    events.dispatchEvent(new Event('pageshow'));
    expect(await codeOf(port.send('x', null))).toBe('disposed');
    expect(await codeOf(port.exportNote('x'))).toBe('disposed');
  });
});
