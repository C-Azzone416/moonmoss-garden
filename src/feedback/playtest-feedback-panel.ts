/**
 * Playtest feedback UI: a small Feedback entry plus a Settings invite dialog, both native modal
 * dialogs. Nothing is sent or captured unless the player clicks; invitation text is cleared as soon
 * as it is read; every status line is a fixed string (never an error message or a credential).
 */

import './playtest-feedback-panel.css';
import type { PlaytestFeedbackPort, PlaytestFeedbackNotice } from './framebriar';

export interface FeedbackPanelOptions {
  /** One current frame of the game canvas only, or null when it cannot be captured. Called only on click. */
  capture: () => Promise<Blob | null>;
}

export const NOTE_LIMIT = 2000;
const MAX_PHOTO_BYTES = 4_000_000;

export const STATUS_TEXT = {
  unavailable: 'Sending is not set up on this device. You can still download your note.',
  disconnected: 'Not connected. Paste an invitation to send notes.',
  connected: 'Connected. Notes you send are saved on this device first.',
  expired: 'Your invitation expired. Connect again with a new one, or download your note.',
  offline: 'You are offline. Download your note, or send once you are back online.',
} as const;

const MESSAGES = {
  connecting: 'Connecting…',
  connectedNow: 'Connected.',
  connectFailed: 'Could not connect. Check the invitation and try again.',
  disconnecting: 'Disconnecting…',
  disconnectedNow: 'Disconnected.',
  disconnectFailed: 'Could not disconnect. Try again.',
  sending: 'Sending…',
  sent: 'Saved locally. It is not received yet; it goes out when the connection allows.',
  received: 'Received: a note saved earlier reached the team. It may not be the one you just wrote.',
  sendFailed: 'Could not send. Your note is still here; try again or download it.',
    noteNeeded: 'Write a note first.',
  downloaded: 'Note downloaded.',
  downloadFailed: 'Could not download the note.',
  captureFailed: 'Could not capture the game picture.',
} as const;

const NOTICE_TEXT: Record<PlaytestFeedbackNotice, string> = {
  expired: STATUS_TEXT.expired,
  'access-required': 'Connect with an invitation to send notes.',
  'connection-uncertain': 'We could not confirm the connection. Your saved notes are safe on this device.',
  'enrollment-response-rejected': 'That invitation could not be used. Ask for a new one.',
  'migration-required': 'Saved notes need an update before they can be sent.',
  'unsupported-origin': 'Sending is not available from this address. You can still download your note.',
  'storage-unavailable': 'This browser cannot save notes on this device. You can still download your note.',
};
const noticeText = (n: PlaytestFeedbackNotice | null) => (n ? NOTICE_TEXT[n] ?? null : null);
const FAILURE_TEXT: Record<string, string> = {
  busy: 'Another action is in progress. Try again in a moment.',
  'not-enrolled': 'Connect with an invitation first, or download your note.',
  'storage-full': 'This device has no room to save the note. Download it instead.',
  'storage-uncertain': 'We could not confirm the note was saved. Check before sending it again.',
  'enrollment-changed': 'The connection changed. Review and send again.',
};
const sendFailure = (e: unknown) => FAILURE_TEXT[(e as { code?: string } | null)?.code ?? ''] ?? MESSAGES.sendFailed;

const CONNECT_FAILURE: Record<string, string> = {
  'invalid-invitation': 'That invitation does not look right. Check it and try again.',
  rejected: 'That invitation could not be used. Ask for a new one.',
  denied: 'That invitation was refused. Ask for a new one.',
  uncertain: 'We could not confirm the connection. Check Settings before trying again.',
  busy: 'Another action is in progress. Try again in a moment.',
  unavailable: STATUS_TEXT.unavailable,
};
const codeOf = (e: unknown) => (e as { code?: string } | null)?.code ?? '';

let uid = 0;

type Settings = ReturnType<typeof makeSettings>;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, onClick: () => void, primary = false) {
  const b = el('button', primary ? 'playtest-feedback-primary' : undefined, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** Shared native modal shell; game key and context-menu shortcuts never reach the window from it. */
function makeDialog(title: string) {
  const id = `playtest-feedback-${++uid}`;
  const dialog = el('dialog', 'playtest-feedback-dialog');
  dialog.setAttribute('aria-labelledby', `${id}-title`);
  const h = el('h2', undefined, title);
  h.id = `${id}-title`;
  const status = el('p', 'playtest-feedback-status');
  status.setAttribute('role', 'status');
  status.id = `${id}-status`;
  dialog.setAttribute('aria-describedby', status.id);
  for (const type of ['keydown', 'keyup', 'contextmenu'] as const) dialog.addEventListener(type, e => e.stopPropagation());
  return { id, dialog, h, status };
}

function makeSettings(port: PlaytestFeedbackPort, online: () => boolean) {
  const { id, dialog, h, status } = makeDialog('Settings');
  dialog.classList.add('playtest-feedback-settings');
  const sub = el('h3', undefined, 'Playtest feedback');
  const state = el('p', 'playtest-feedback-state');
  const label = el('label', undefined, 'Invitation');
  label.htmlFor = `${id}-invite`;
  const input = el('input');
  input.id = `${id}-invite`;
  input.type = 'password';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('data-lpignore', 'true');
  const actions = el('div', 'playtest-feedback-actions');
  let busy = false, note = '', token = 0;
  const connect = button('Connect', () => {
    // Read and clear at once so the secret never lingers in the field, even if the call fails.
    const invitation = input.value.trim();
    input.value = '';
    if (!invitation) { note = MESSAGES.connectFailed; render(); return; }
    void run(MESSAGES.connecting, () => port.connect(invitation), MESSAGES.connectedNow, MESSAGES.connectFailed);
  }, true);
  const disconnect = button('Disconnect', () => void run(MESSAGES.disconnecting, () => port.disconnect(), MESSAGES.disconnectedNow, MESSAGES.disconnectFailed));
  const close = button('Close', () => dialog.close());
  actions.append(connect, disconnect, close);
  dialog.append(h, sub, state, status, label, input, actions);

  async function run(pending: string, action: () => Promise<void>, ok: string, fail: string) {
    const mine = ++token;
    busy = true; note = pending; render();
    // The adapter owns connect timeouts; the UI stays busy until the call settles so a late win never invites a retry.
    try {
      await action();
      if (mine === token) note = ok;
    } catch (e) { if (mine === token) note = CONNECT_FAILURE[codeOf(e)] ?? fail; }
    if (mine === token) { busy = false; render(); }
  }

  function render() {
    const s = port.status();
    state.textContent = !s.connectAvailable ? STATUS_TEXT.unavailable
      : s.expired ? STATUS_TEXT.expired : s.connected ? STATUS_TEXT.connected : STATUS_TEXT.disconnected;
    status.textContent = note || noticeText(s.notice) || (s.connectAvailable && !online() ? STATUS_TEXT.offline : '');
    const ab = busy || !!s.busy;
    connect.disabled = ab || !s.connectAvailable || s.connected && !s.expired;
    disconnect.disabled = ab || !s.connectAvailable || !s.connected && !s.expired;
    input.disabled = ab || !s.connectAvailable || s.connected && !s.expired;
    close.disabled = busy;
  }
  dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
  dialog.addEventListener('close', () => { input.value = ''; note = ''; render(); });
  render();
  return { element: dialog, render, input, connect, reset() { token++; busy = false; input.value = ''; } };
}

function makeFeedback(port: PlaytestFeedbackPort, options: FeedbackPanelOptions, online: () => boolean) {
  const { id, dialog, h, status } = makeDialog('Send feedback');
  dialog.classList.add('playtest-feedback-feedback');
  const hint = el('p', 'playtest-feedback-hint');
  const label = el('label', undefined, 'Your note');
  label.htmlFor = `${id}-note`;
  const area = el('textarea');
  area.id = `${id}-note`;
  area.maxLength = NOTE_LIMIT;
  area.rows = 6;
  const count = el('small', 'playtest-feedback-count');
  const capture = el('label', 'playtest-feedback-check');
  const check = el('input');
  check.type = 'checkbox';
  capture.append(check, document.createTextNode(' Include a picture of the game board'));
  const photoBox = el('div', 'playtest-feedback-photo');
  photoBox.hidden = true;
  const img = el('img');
  img.alt = 'Preview of the game picture that will be sent';
  const removePhoto = button('Remove picture', () => setPhoto(null));
  photoBox.append(img, removePhoto);
  const receivedLine = el('p', 'playtest-feedback-received');
  receivedLine.setAttribute('role', 'status');
  const actions = el('div', 'playtest-feedback-actions');
  const review = button('Review', () => { if (!area.value.trim()) { note = MESSAGES.noteNeeded; render(); return; } reviewing = true; note = ''; render(); sendBtn.focus(); }, true);
  const sendBtn = button('Send', () => void send(), true);
  const edit = button('Edit', () => { reviewing = false; note = ''; render(); area.focus(); });
  const download = button('Download note (JSON)', () => void exportNote());
  const close = button('Close', () => dialog.close());
  actions.append(review, sendBtn, edit, download, close);
  dialog.append(h, hint, status, label, area, count, capture, photoBox, receivedLine, actions);

  let reviewing = false, busy = false, grabbing = false, note = '', photo: Blob | null = null, photoUrl: string | null = null, token = 0, grab = 0;

  function setPhoto(blob: Blob | null) {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photo = blob;
    photoUrl = blob ? URL.createObjectURL(blob) : null;
    img.removeAttribute('src');
    if (photoUrl) img.src = photoUrl;
    check.checked = !!blob;
    render();
  }
  check.addEventListener('change', async () => {
    const mine = ++grab;
    if (!check.checked) { grabbing = false; setPhoto(null); return; }
    if (!canSendNow()) { check.checked = false; return; }
    // Opt-in: one capture happens now, only because it was just ticked. Review and Send wait for it.
    grabbing = true; render();
    let blob: Blob | null = null;
    try { blob = await options.capture(); } catch { blob = null; }
    if (mine !== grab) return; // closed or unticked meanwhile: the frame is discarded
    grabbing = false;
    if (!blob || blob.size > MAX_PHOTO_BYTES) { note = MESSAGES.captureFailed; setPhoto(null); return; }
    note = ''; setPhoto(blob);
  });
  area.addEventListener('input', render);

  /** Saving a report needs an adapter that can take it: an earlier opt-in, or a live ready connection. */
  function canSendNow() {
    const s = port.status();
    return s.connectAvailable && !s.busy && (s.enrolled || s.connected && !s.expired && online());
  }
  async function send() {
    const text = area.value.trim();
    if (busy || grabbing || !text || !canSendNow()) return;
    const mine = ++token;
    // The adapter owns send timeouts; stay busy until it settles so a late commit never invites a duplicate.
    busy = true; note = MESSAGES.sending; render();
    try {
      await port.send(text, photo);
      if (mine !== token) return;
      area.value = ''; setPhoto(null); reviewing = false; note = MESSAGES.sent;
    } catch (e) { if (mine === token) note = sendFailure(e); }
    if (mine === token) { busy = false; render(); }
  }
  async function exportNote() {
    const text = area.value.trim();
    if (busy || grabbing) return;
    if (!text) { note = MESSAGES.noteNeeded; render(); return; }
    const mine = ++token;
    busy = true; render();
    try {
      const { blob, name } = await port.exportNote(text);
      if (mine !== token) return;
      const url = URL.createObjectURL(blob);
      const a = el('a');
      a.href = url; a.download = name.replace(/[^\w.-]/g, '_') || 'moonmoss-note.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      note = MESSAGES.downloaded;
    } catch { if (mine === token) note = MESSAGES.downloadFailed; }
    if (mine === token) { busy = false; render(); }
  }

  function render() {
    const s = port.status();
    const canSend = canSendNow();
    const exportOnly = !s.connectAvailable;
    const hasText = area.value.trim().length > 0;
    const idle = !busy && !s.busy && !grabbing;
    // The screenshot opt-in only appears when a report can actually carry it.
    if (!canSend && photo && !busy) setPhotoQuiet();
    capture.hidden = !canSend;
    count.textContent = `${area.value.length} / ${NOTE_LIMIT}`;
    photoBox.hidden = !photo;
    area.readOnly = reviewing; // the reviewed text is exactly what is saved
    area.disabled = busy || !!s.busy;
    check.disabled = !idle || reviewing;
    review.hidden = reviewing || exportOnly;
    sendBtn.hidden = !reviewing || exportOnly;
    edit.hidden = !reviewing || exportOnly;
    review.disabled = !idle || !hasText;
    sendBtn.disabled = !idle || !canSend || !hasText;
    download.disabled = !idle || !hasText;
    removePhoto.disabled = !idle || reviewing;
    close.disabled = busy;
    hint.textContent = exportOnly ? 'Sending is not set up here. Download your note as a JSON file (text only); nothing is sent or captured.'
      : reviewing ? `Review: this note${photo ? ' and the picture' : ''} will be saved on this device and sent when connected. Nothing else is included.`
      : 'Tell us what you noticed. Nothing is saved or sent until you choose Send.';
    const live = s.connected && !s.expired && online();
    const why = exportOnly ? '' : noticeText(s.notice) ?? (s.expired ? STATUS_TEXT.expired : !s.connected ? STATUS_TEXT.disconnected : !online() ? STATUS_TEXT.offline : '');
    const held = s.held ? `${s.held} saved from an earlier connection will not be sent.` : '';
    const queued = s.queued ? `${s.queued} saved locally, not received yet.` : '';
    status.textContent = note || (!exportOnly && (!canSend || !live) && (reviewing || !canSend) ? why : '') || [queued, held].filter(Boolean).join(' ');
  }
  // Drops a held picture without re-rendering recursively.
  function setPhotoQuiet() {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photo = null; photoUrl = null; img.removeAttribute('src'); check.checked = false;
  }
  dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
  dialog.addEventListener('close', () => {
    reviewing = false; note = ''; grab++; grabbing = false; setPhotoQuiet(); receivedLine.textContent = ''; render();
  });
  render();
  return {
    element: dialog, render, area,
    received() { receivedLine.textContent = MESSAGES.received; },
    reset() { token++; grab++; grabbing = false; busy = false; setPhotoQuiet(); },
  };
}

/** Mounts the Feedback and Settings entries; returns teardown that also disposes the port. */
export function mountFeedbackPanel(parent: HTMLElement, port: PlaytestFeedbackPort, options: FeedbackPanelOptions) {
  const online = () => navigator.onLine !== false;
  const bar = el('div', 'playtest-feedback-bar');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Playtest');
  const settings: Settings = makeSettings(port, online);
  const feedback = makeFeedback(port, options, online);
  const open = (dialog: HTMLDialogElement, opener: HTMLElement, focus: HTMLElement) => {
    if (dialog.open) return;
    const back = () => { dialog.removeEventListener('close', back); if (opener.isConnected) opener.focus(); };
    dialog.addEventListener('close', back);
    dialog.showModal();
    focus.focus();
  };
  const feedbackBtn = button('Feedback', () => open(feedback.element, feedbackBtn, feedback.area));
  const settingsBtn = button('Settings', () => open(settings.element, settingsBtn, settings.input.disabled ? settings.connect : settings.input));
  feedbackBtn.className = settingsBtn.className = 'playtest-feedback-entry';
  bar.append(feedbackBtn, settingsBtn);
  parent.append(bar, feedback.element, settings.element);
  const refresh = () => { settings.render(); feedback.render(); };
  const stopReceived = port.onReceived(() => feedback.received());
  const unsubscribe = port.subscribe(refresh);
  window.addEventListener('online', refresh);
  window.addEventListener('offline', refresh);
  let destroyed = false;
  return {
    element: bar,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsubscribe(); stopReceived();
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      settings.reset(); feedback.reset();
      for (const d of [feedback.element, settings.element]) { if (d.open) d.close(); }
      feedback.area.value = '';
      bar.remove(); feedback.element.remove(); settings.element.remove();
      try { port.dispose(); } catch { /* teardown must not throw */ }
    },
  };
}
