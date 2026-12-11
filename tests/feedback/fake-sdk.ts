// A scripted stand-in for the SDK subset the port uses. It is not SDK source and makes no network calls.
import type {
  FramebriarSdk, SdkAccess, SdkAccessView, SdkOutbox, SdkOutboxView, SdkPrepared, SdkReceipt,
} from '../../src/feedback/framebriar';

/** A clearly synthetic credential-shaped value: exactly 43 base64url characters. */
export const synthetic = (label: string) => `SYNTHETIC-${label}-`.padEnd(43, '0');

export interface FakeSdk extends FramebriarSdk {
  readonly calls: string[];
  readonly accessOptions: Record<string, unknown>[];
  readonly outboxOptions: Record<string, unknown>[];
  readonly prepared: { blob: Blob | null; captureContext: Record<string, unknown>; notes: string }[];
  readonly enqueued: { report: unknown; enrollmentRef: string; includeDiagnostics: boolean }[];
  setView(view: Partial<SdkAccessView>): void;
  setOutbox(view: Partial<SdkOutboxView>): void;
  receipt(ack: SdkReceipt): void;
  connectResult: (invitation: string) => { ok: boolean; view?: Partial<SdkAccessView> } | Promise<never>;
  enqueueError: unknown;
  enrollmentRef: string | null;
}

export function createFakeSdk(): FakeSdk {
  let view: SdkAccessView = { state: 'disconnected', connected: false, canCapture: false, notice: null };
  let box: SdkOutboxView = { items: 0, heldForEnrollment: 0 };
  const accessListeners = new Set<(v: SdkAccessView) => void>();
  const boxListeners = new Set<(v: SdkOutboxView) => void>();
  let onReceipt: ((ack: SdkReceipt) => void) | undefined;
  let ids = 0;
  const fake: FakeSdk = {
    calls: [], accessOptions: [], outboxOptions: [], prepared: [], enqueued: [],
    connectResult: () => ({ ok: true, view: { state: 'connected', connected: true, canCapture: true, notice: null } }),
    enqueueError: null,
    enrollmentRef: 'local-ref-1',
    setView(next) { view = { ...view, ...next }; for (const fn of accessListeners) fn(view); },
    setOutbox(next) { box = { ...box, ...next }; for (const fn of boxListeners) fn(box); },
    receipt(ack) { onReceipt?.(ack); },
    supportedPlaytestOrigin: (origin) => /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$)/.test(origin),
    createPlaytestAccess(options) {
      fake.calls.push('createPlaytestAccess');
      fake.accessOptions.push(options);
      const access: SdkAccess = {
        endpoint: 'https://service.invalid/api',
        status: () => view,
        subscribe(fn) { accessListeners.add(fn); fn(view); return () => accessListeners.delete(fn); },
        async start() { fake.calls.push('access.start'); return view; },
        stop() { fake.calls.push('access.stop'); },
        async connect(invitation) {
          fake.calls.push('access.connect');
          const result = await fake.connectResult(invitation);
          fake.setView(result.view ?? {});
          return result.ok;
        },
        async disconnect() {
          fake.calls.push('access.disconnect');
          fake.setView({ state: 'disconnected', connected: false, canCapture: false, notice: null });
          return { forgotten: true, revoked: true };
        },
        async enrollmentState() { return { enrollmentRef: fake.enrollmentRef, active: view.connected }; },
        async getTokenFor() { return undefined; },
        dispose() { fake.calls.push('access.dispose'); accessListeners.clear(); },
      };
      return access;
    },
    createDurableFeedback(options) {
      fake.calls.push('createDurableFeedback');
      fake.outboxOptions.push(options);
      onReceipt = options.onReceipt as (ack: SdkReceipt) => void;
      const outbox: SdkOutbox = {
        status: () => box,
        subscribe(fn) { boxListeners.add(fn); fn(box); return () => boxListeners.delete(fn); },
        async start() { fake.calls.push('outbox.start'); },
        stop() { fake.calls.push('outbox.stop'); },
        async enqueue(args) {
          fake.calls.push('outbox.enqueue');
          if (fake.enqueueError) throw fake.enqueueError;
          fake.enqueued.push(args);
          fake.setOutbox({ items: box.items + 1 });
          return { status: 'saved-local', sent: false };
        },
      };
      return outbox;
    },
    async prepareLocalFeedback(args) {
      fake.calls.push('prepareLocalFeedback');
      fake.prepared.push(args);
      const id = `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`;
      const report = { v: 1, id, notes: args.notes, ...args.captureContext };
      const prepared: SdkPrepared = {
        report,
        media: args.blob,
        metadata: new Blob([JSON.stringify(report)], { type: 'application/json' }),
        filenames: { media: null, metadata: `${String(args.captureContext.gameId)}-${id}.json` },
      };
      return prepared;
    },
  };
  return fake;
}
