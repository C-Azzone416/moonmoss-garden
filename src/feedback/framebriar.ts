// Private playtest feedback port (issue #68) over the pinned official browser SDK.
//
// Public builds: createPlaytestFeedbackPort() returns null and the rest of this module is dead
// code. scripts/framebriar-sdk.mjs then checks that the bundle has no SDK markers.
// Private builds: one application-lifetime port wraps createPlaytestAccess, createDurableFeedback
// and prepareLocalFeedback. The game ID and origins come only from the committed approved
// binding. While that is null the port is export-only: no access controller, no outbox and no
// network. The port never imports telemetry, capture, replay or diagnostics, enrolls only on an
// explicit connect(invitation), and send() resolves on the local commit, not on receipt.
import { sdk as selectedSdk } from 'virtual:moonmoss-playtest-sdk';
import { APPROVED_FRAMEBRIAR_BINDING, EXPORT_GAME_ID, type FramebriarBinding } from './framebriar-binding';

export type { FramebriarBinding } from './framebriar-binding';

// ---- Port contract (consumed by the UI owner) ----------------------------------------------

export type PlaytestFeedbackNotice =
  | 'expired' | 'access-required' | 'connection-uncertain' | 'enrollment-response-rejected'
  | 'migration-required' | 'unsupported-origin' | 'storage-unavailable';

export interface PlaytestFeedbackStatus {
  /** Settings may offer invitation entry (approved binding, authorized origin, not disposed). */
  readonly connectAvailable: boolean;
  /** A working upload credential exists right now. */
  readonly connected: boolean;
  /** The enrollment deadline passed; show a persistent notice until replaced or cleared. */
  readonly expired: boolean;
  /** Previously opted in (also offline, expired or revoked): Send saves on this device. */
  readonly enrolled: boolean;
  /** A notice to show outside Settings, or null. */
  readonly notice: PlaytestFeedbackNotice | null;
  /** A connect or disconnect is in progress. */
  readonly busy: boolean;
  /** Unsent reports saved on this device (including held ones). */
  readonly queued: number;
  /** Saved reports held from a different enrollment. They're never sent automatically. */
  readonly held: number;
}

export type PlaytestFeedbackErrorCode =
  | 'unavailable' | 'busy' | 'disposed' | 'invalid-invitation' | 'rejected' | 'denied' | 'uncertain'
  | 'not-enrolled' | 'invalid-input' | 'storage-full' | 'storage-uncertain' | 'storage' | 'enrollment-changed';

/** Closed error codes only. Raw SDK errors, responses and credentials are never attached. */
export class PlaytestFeedbackError extends Error {
  readonly code: PlaytestFeedbackErrorCode;
  constructor(code: PlaytestFeedbackErrorCode) {
    super(`Playtest feedback: ${code}`);
    this.name = 'PlaytestFeedbackError';
    this.code = code;
  }
}

export interface PlaytestFeedbackPort {
  status(): PlaytestFeedbackStatus;
  /** Called after any status change. Read status() for the new value. */
  subscribe(listener: () => void): () => void;
  /** Explicit opt-in with a user-entered invitation. Clear the input field immediately. */
  connect(invitation: string): Promise<void>;
  /** Forgets enrollment on this device (saved reports are held, not deleted) and tries to revoke it. */
  disconnect(): Promise<void>;
  /** Resolves once the report is committed on this device ("Saved on this device"), not received. */
  send(notes: string, photo: Blob | null): Promise<void>;
  /** A saved report was received by the service. Separate from send(). */
  onReceived(listener: (reportId: string) => void): () => void;
  /** A local JSON note file for manual sharing. It needs no enrollment and makes no network request. */
  exportNote(notes: string): Promise<{ blob: Blob; name: string }>;
  dispose(): void;
}

// ---- The SDK subset this port uses (pinned @masra91/framebriar@0.10.0) ------------------------

export interface SdkAccessView {
  readonly state: string;
  readonly connected: boolean;
  readonly canCapture: boolean;
  readonly notice: string | null;
}
export interface SdkEnrollmentState { readonly enrollmentRef: string | null; readonly active: boolean }
export interface SdkAccess {
  readonly endpoint: string;
  status(): SdkAccessView;
  subscribe(fn: (view: SdkAccessView) => void): () => void;
  start(): Promise<unknown>;
  stop(): void;
  connect(invitation: string): Promise<boolean>;
  disconnect(): Promise<{ forgotten: boolean; revoked: boolean | null }>;
  enrollmentState(): Promise<SdkEnrollmentState>;
  getTokenFor(ref: string): Promise<string | undefined>;
  dispose(): void;
}
export interface SdkOutboxView { readonly items: number; readonly heldForEnrollment: number }
export interface SdkReceipt { readonly id: string; readonly gameId: string; readonly status: string }
export interface SdkOutbox {
  status(): SdkOutboxView;
  subscribe(fn: (view: SdkOutboxView) => void): () => void;
  start(): Promise<unknown>;
  stop(): void;
  enqueue(args: { report: unknown; media: Blob | null; enrollmentRef: string; includeDiagnostics: boolean }): Promise<unknown>;
}
export interface SdkPrepared {
  readonly report: { readonly id: string };
  readonly media: Blob | null;
  readonly metadata: Blob;
  readonly filenames: { readonly media: string | null; readonly metadata: string };
}
/** Injected delivery used by tests; production uses the SDK's own transport. */
export type SdkSend = (args: {
  report: unknown; media: Blob | null; endpoint: string; getToken: () => Promise<string | undefined>; signal: AbortSignal;
}) => Promise<unknown>;
export interface FramebriarSdk {
  createPlaytestAccess(options: Record<string, unknown>): SdkAccess;
  supportedPlaytestOrigin(origin: string): boolean;
  createDurableFeedback(options: Record<string, unknown>): SdkOutbox;
  prepareLocalFeedback(args: { blob: Blob | null; captureContext: Record<string, unknown>; notes: string }): Promise<SdkPrepared>;
}

// ---- Port implementation --------------------------------------------------------------------

/** Mock transport. It's required for any binding other than the approved one, so fixtures never reach the service. */
export interface FramebriarTransport { readonly fetchImpl: typeof fetch; readonly send: SdkSend }

export interface FramebriarPortOptions {
  sdk: FramebriarSdk;
  /** null: export-only. */
  binding: FramebriarBinding | null;
  /** Report provenance: 7–40 lowercase hex, or null when unknown. */
  buildSha: string | null;
  /** The page origin, checked against binding.origins. Anything else fails closed. */
  origin: string | undefined;
  /** pagehide/pageshow/online target (window). */
  events?: EventTarget | null;
  transport?: FramebriarTransport;
  indexedDB?: IDBFactory;
  now?: () => number;
}

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const INVITATION = /^[A-Za-z0-9_-]{43}$/;
// Service invitations, upload and refresh tokens are standalone 43-character base64url strings.
// The SDK's report redaction catches labelled credentials, not bare ones, so remove them here.
const BARE_TOKEN = /(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g;
export const REMOVED_TOKEN_TEXT = '[removed]';
export function stripCredentialShapes(notes: string): string {
  return String(notes).replace(BARE_TOKEN, REMOVED_TOKEN_TEXT);
}
/** True when something other than whitespace and credential-shaped tokens is left. */
export function hasMeaningfulNotes(notes: string): boolean {
  return String(notes).replace(BARE_TOKEN, '').trim() !== '';
}

const NOTICES: ReadonlySet<string> = new Set<PlaytestFeedbackNotice>([
  'expired', 'access-required', 'connection-uncertain', 'enrollment-response-rejected', 'migration-required',
]);
const ENQUEUE_CODES: Readonly<Record<string, PlaytestFeedbackErrorCode>> = {
  'storage-full': 'storage-full', 'storage-uncertain': 'storage-uncertain', 'enrollment-changed': 'enrollment-changed',
  'invalid-input': 'invalid-input',
};

function sameStatus(a: PlaytestFeedbackStatus, b: PlaytestFeedbackStatus): boolean {
  return a.connectAvailable === b.connectAvailable && a.connected === b.connected && a.expired === b.expired &&
    a.enrolled === b.enrolled && a.notice === b.notice && a.busy === b.busy && a.queued === b.queued && a.held === b.held;
}

export function createFramebriarPort(options: FramebriarPortOptions): PlaytestFeedbackPort {
  const { sdk, binding, transport, events = null, now = () => Date.now() } = options;
  // Checked before any SDK factory runs. A malformed mock must not fall through to the real transport.
  const callableTransport = transport !== undefined && transport !== null &&
    typeof transport.fetchImpl === 'function' && typeof transport.send === 'function';
  if (transport !== undefined && !callableTransport) throw new Error('A mock transport needs callable fetchImpl and send');
  if (binding !== null && binding !== APPROVED_FRAMEBRIAR_BINDING && !callableTransport) {
    throw new Error('An unapproved feedback binding needs a mock transport');
  }
  const buildSha = options.buildSha !== null && /^[a-f0-9]{7,40}$/.test(options.buildSha) ? options.buildSha : null;
  const origin = options.origin;
  const originAllowed = binding !== null && typeof origin === 'string' && binding.origins.includes(origin) &&
    sdk.supportedPlaytestOrigin(origin);
  const gameId = binding?.gameId ?? EXPORT_GAME_ID;
  const storageOptions = options.indexedDB ? { indexedDB: options.indexedDB } : {};

  let access: SdkAccess | null = null;
  let outbox: SdkOutbox | null = null;
  let disposed = false;
  let paused = false;
  const listeners = new Set<() => void>();
  const receivedListeners = new Set<(reportId: string) => void>();
  const unsubscribers: Array<() => void> = [];

  if (binding !== null && originAllowed) {
    access = sdk.createPlaytestAccess({
      gameId, buildSha, origin, events, now, ...storageOptions,
      ...(transport ? { fetchImpl: transport.fetchImpl } : {}),
    });
    outbox = sdk.createDurableFeedback({
      gameId, buildSha, endpoint: access.endpoint, enrollment: access, events, now, ...storageOptions,
      ...(transport ? { send: transport.send } : {}),
      onReceipt: (ack: SdkReceipt) => {
        if (disposed || ack?.gameId !== gameId || typeof ack.id !== 'string') return;
        for (const fn of receivedListeners) { try { fn(ack.id); } catch { /* listeners can't affect delivery */ } }
      },
    });
  }

  const read = (): PlaytestFeedbackStatus => {
    const view = access?.status();
    const box = outbox?.status();
    const sdkNotice = view?.notice ?? null;
    const notice: PlaytestFeedbackNotice | null =
      binding !== null && !originAllowed ? 'unsupported-origin'
        : view?.state === 'storage-unavailable' ? 'storage-unavailable'
          : sdkNotice !== null && NOTICES.has(sdkNotice) ? sdkNotice as PlaytestFeedbackNotice : null;
    return Object.freeze({
      connectAvailable: access !== null && !disposed,
      connected: !disposed && view?.connected === true,
      expired: !disposed && (sdkNotice === 'expired' || view?.state === 'expired'),
      enrolled: !disposed && view?.canCapture === true,
      notice: disposed ? null : notice,
      busy: !disposed && (view?.state === 'connecting' || view?.state === 'disconnecting'),
      queued: disposed ? 0 : Math.max(0, box?.items ?? 0),
      held: disposed ? 0 : Math.max(0, box?.heldForEnrollment ?? 0),
    });
  };
  let current = read();
  const changed = () => {
    const next = read();
    if (sameStatus(current, next)) return;
    current = next;
    for (const fn of listeners) { try { fn(); } catch { /* UI errors can't affect feedback */ } }
  };

  const start = () => {
    // start() restores and silently refreshes an existing enrollment. It never redeems.
    void access?.start().catch(() => {});
    void outbox?.start().catch(() => {});
  };
  const stop = () => { outbox?.stop(); access?.stop(); };
  const onPageHide = () => { if (!disposed && !paused) { paused = true; stop(); } };
  const onPageShow = () => { if (!disposed && paused) { paused = false; start(); } };

  if (access && outbox) {
    unsubscribers.push(access.subscribe(changed), outbox.subscribe(changed));
    events?.addEventListener('pagehide', onPageHide);
    events?.addEventListener('pageshow', onPageShow);
    start();
  }

  const ensureLive = () => {
    if (disposed) throw new PlaytestFeedbackError('disposed');
  };
  const captureContext = () => ({
    gameId, buildSha, scene: 'playtest', platform: 'web', input: 'unknown', capturedAt: new Date(now()).toISOString(),
  });
  const typed = (notes: string) => (typeof notes === 'string' ? notes : '');

  // After an uncertain or failed local save, retrying the same note reuses the same report ID.
  let retry: { notes: string; photo: Blob | null; ref: string; prepared: SdkPrepared } | null = null;

  return Object.freeze({
    status: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async connect(invitation: string) {
      ensureLive();
      if (!access) throw new PlaytestFeedbackError('unavailable');
      if (current.busy) throw new PlaytestFeedbackError('busy');
      const code = typeof invitation === 'string' ? invitation.trim() : '';
      if (!INVITATION.test(code)) throw new PlaytestFeedbackError('invalid-invitation');
      let ok = false;
      try { ok = await access.connect(code); } catch { ok = false; }
      changed();
      if (ok) return;
      if (disposed) throw new PlaytestFeedbackError('disposed');
      const view = access.status();
      throw new PlaytestFeedbackError(
        view.state === 'storage-unavailable' ? 'storage'
          : view.notice === 'enrollment-response-rejected' ? 'rejected'
            : view.notice === 'access-required' ? 'denied' : 'uncertain');
    },
    async disconnect() {
      ensureLive();
      if (!access) throw new PlaytestFeedbackError('unavailable');
      if (current.busy) throw new PlaytestFeedbackError('busy');
      let forgotten = false;
      try { ({ forgotten } = await access.disconnect()); } catch { forgotten = false; }
      retry = null;
      changed();
      if (!forgotten) throw new PlaytestFeedbackError('storage');
    },
    async send(notes: string, photo: Blob | null) {
      ensureLive();
      if (!access || !outbox) throw new PlaytestFeedbackError('unavailable');
      if (!current.enrolled) throw new PlaytestFeedbackError('not-enrolled');
      const text = stripCredentialShapes(typed(notes));
      if (photo !== null && (!(photo instanceof Blob) || photo.type !== 'image/png' || photo.size === 0 || photo.size > MAX_PHOTO_BYTES)) {
        throw new PlaytestFeedbackError('invalid-input');
      }
      // Text-only needs real text, not only credentials. A reviewed PNG may carry any notes.
      if (photo === null && !hasMeaningfulNotes(typed(notes))) throw new PlaytestFeedbackError('invalid-input');
      let ref: string | null;
      try { ref = (await access.enrollmentState()).enrollmentRef; } catch { throw new PlaytestFeedbackError('storage'); }
      ensureLive();
      if (typeof ref !== 'string') throw new PlaytestFeedbackError('not-enrolled');
      let prepared: SdkPrepared;
      if (retry && retry.notes === text && retry.photo === photo && retry.ref === ref) {
        prepared = retry.prepared;
      } else {
        try { prepared = await sdk.prepareLocalFeedback({ blob: photo, captureContext: captureContext(), notes: text }); }
        catch { throw new PlaytestFeedbackError('invalid-input'); }
      }
      ensureLive();
      try {
        await outbox.enqueue({ report: prepared.report, media: prepared.media, enrollmentRef: ref, includeDiagnostics: false });
      } catch (error) {
        const raw = (error as { code?: unknown } | null)?.code;
        const code = typeof raw === 'string' && Object.hasOwn(ENQUEUE_CODES, raw) ? ENQUEUE_CODES[raw] : 'storage';
        // A dead or invalid prepared object must not be reused. Anything else may retry by the same ID.
        retry = code === 'enrollment-changed' || code === 'invalid-input' ? null : { notes: text, photo, ref, prepared };
        changed();
        throw new PlaytestFeedbackError(code);
      }
      retry = null;
      changed();
    },
    onReceived(listener: (reportId: string) => void) {
      receivedListeners.add(listener);
      return () => { receivedListeners.delete(listener); };
    },
    async exportNote(notes: string) {
      ensureLive();
      if (!hasMeaningfulNotes(typed(notes))) throw new PlaytestFeedbackError('invalid-input');
      const text = stripCredentialShapes(typed(notes));
      let prepared: SdkPrepared;
      try { prepared = await sdk.prepareLocalFeedback({ blob: null, captureContext: captureContext(), notes: text }); }
      catch { throw new PlaytestFeedbackError('invalid-input'); }
      return { blob: prepared.metadata, name: prepared.filenames.metadata };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      retry = null;
      events?.removeEventListener('pagehide', onPageHide);
      events?.removeEventListener('pageshow', onPageShow);
      for (const off of unsubscribers.splice(0)) off();
      outbox?.stop();
      access?.dispose();
      current = read();
      for (const fn of listeners) { try { fn(); } catch { /* ignore */ } }
      listeners.clear();
      receivedListeners.clear();
    },
  });
}

// ---- Application entry point ------------------------------------------------------------------

let instance: PlaytestFeedbackPort | null = null;
let instanceDisposed = false;

/**
 * Returns the application-lifetime port, or null in public builds. Create it once at startup.
 * Later calls return the same port until it is disposed.
 */
export function createPlaytestFeedbackPort(): PlaytestFeedbackPort | null {
  if (!__MOONMOSS_PRIVATE_FEEDBACK__ || selectedSdk === null) return null;
  if (instance && !instanceDisposed) return instance;
  const port = createFramebriarPort({
    sdk: selectedSdk as FramebriarSdk,
    binding: APPROVED_FRAMEBRIAR_BINDING,
    buildSha: __MOONMOSS_BUILD_SHA__,
    origin: globalThis.location?.origin,
    events: typeof window === 'undefined' ? null : window,
  });
  instanceDisposed = false;
  instance = Object.freeze({ ...port, dispose() { instanceDisposed = true; port.dispose(); } });
  return instance;
}
