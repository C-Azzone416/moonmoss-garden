import { eveningController, focusFootprint, moveFootprint, ghost, place, select, undoPlacement, type EveningController } from './evening-controller';
import { isOnIsland } from '../rules/board';
import { neighbour, type Hex } from '../rules/hex';
import { createDriftTray } from './drift-tray';
import { createFirstRunShell } from './first-run-shell';
import { createNightfallDriver, planNightfall, type MotionClock } from './nightfall-motion';
import { createNightfallOverlay } from './nightfall-overlay';
import type { Container } from 'pixi.js';
import { placementFit } from './placement-fit';

let boardStatusId = 0;

/** Owns the controller and all listeners for one mounted play session. */
export function createEveningSession(initial: EveningController, canvas: HTMLCanvasElement,
  screen: { width: number; height: number }, board: {
    snap(state: EveningController, point: { x: number; y: number } | null): EveningController;
    update(state: EveningController): void;
    settle(hexes: readonly [Hex, Hex]): { cancel(): void };
    addNightfallOverlay?(view: Container): void;
  }, options: { clock?: MotionClock<number>; reducedMotion?: () => boolean;
    /** Called after every authoritative state change (and once at mount) so other views can follow the rules state. */
    onChange?: (state: EveningController, message?: string) => void } = {}) {
  let state = initial;
  const attributes = ['tabindex', 'role', 'aria-label', 'aria-describedby'] as const;
  const originalAttributes = new Map(attributes.map(name => [name, canvas.getAttribute(name)]));
  function restoreAttributes() {
    for (const [name, value] of originalAttributes) {
      if (value === null) canvas.removeAttribute(name); else canvas.setAttribute(name, value);
    }
  }
  function syncKeyboardAccess() {
    if (!state.selection || state.game.phase !== 'evening' || state.game.history.length || animating) { restoreAttributes(); return; }
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'group');
    canvas.setAttribute('aria-label', 'Garden board. Arrow keys move the pod. R rotates. Enter or Space plants.');
    canvas.setAttribute('aria-describedby', [originalAttributes.get('aria-describedby'), statusId].filter(Boolean).join(' '));
  }
  let activeSettle: { cancel(): void } | undefined;
  let destroyed = false, animating = false, skipping = false;
  let overlay: ReturnType<typeof createNightfallOverlay> | undefined;
  const shell = createFirstRunShell(state);
  const clock = options.clock ?? { now: () => performance.now(), request: (cb: FrameRequestCallback) => requestAnimationFrame(cb), cancel: (id: number) => cancelAnimationFrame(id) };
  const driver = createNightfallDriver(clock, frame => {
    if (destroyed || !animating) return;
    const message = overlay?.render(frame)?.message;
    if (frame.progress === 1) {
      overlay?.destroy(); overlay = undefined; animating = false; placedSlot = null;
      state = eveningController(frame.plan.finalState);
      board.update(state); shell.update(state); syncKeyboardAccess(); tray.setBusy(false); tray.update(state, message ?? 'Nightfall complete.');
      if (!destroyed) options.onChange?.(state, message);
    } else if (message) tray.update(state, message);
  });
  function reduceMotion() {
    return skipping || (options.reducedMotion?.() ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches));
  }
  function nightfall() {
    if (destroyed || animating || !state.game.history.length) return;
    const plan = planNightfall(state.game);
    cancelSettle(); activePointer = null; animating = true; syncKeyboardAccess(); tray.setBusy(true);
    overlay = createNightfallOverlay(state.game.residents); board.addNightfallOverlay?.(overlay.view);
    driver.start(plan, reduceMotion());
  }
  function cancelSettle() { activeSettle?.cancel(); activeSettle = undefined; }
  let placedSlot: number | null = null;
  let activePointer: number | null = null;
  let mouseAimed = false;
  const tray = createDriftTray(state, (next, keyboardSelection) => {
    change(keyboardSelection ? focusFootprint(next) : next);
    if (keyboardSelection) canvas.focus();
  }, () => {
    const restored = undoPlacement(state);
    if (restored === state || placedSlot === null) return;
    change(select(restored, placedSlot), 'Placement undone. Choose where to plant.');
    placedSlot = null;
  }, nightfall, enabled => {
    skipping = enabled;
    if (enabled) { cancelSettle(); driver.skip(); }
  });
  const statusId = `garden-placement-status-${++boardStatusId}`;
  tray.element.querySelector('[role=status]')!.id = statusId;
  function change(next: EveningController, message?: string) {
    if (next === state && !message) return;
    if (next.selection?.pod !== state.selection?.pod) mouseAimed = false;
    state = next;
    board.update(state);
    shell.update(state);
    syncKeyboardAccess();
    tray.update(state, message ?? placementFit(state.game.board, ghost(state)));
    options.onChange?.(state, message);
  }
  function point(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return { x: (e.clientX - rect.left) * screen.width / rect.width,
      y: (e.clientY - rect.top) * screen.height / rect.height };
  }
  function accepts(e: PointerEvent) { return activePointer === null ? e.pointerType === 'mouse' : e.pointerId === activePointer; }
  function move(e: PointerEvent) {
    if (animating || !accepts(e)) return;
    mouseAimed = e.pointerType === 'mouse' && !!state.selection;
    change(board.snap(state, point(e)));
  }
  function down(e: PointerEvent) {
    if (animating || e.button !== 0 || activePointer !== null) return;
    activePointer = e.pointerId;
    move(e);
  }
  function up(e: PointerEvent) {
    if (animating || activePointer !== e.pointerId) return;
    activePointer = null;
    attemptPlacement();
  }
  function attemptPlacement() {
    const candidate = ghost(state);
    if (!candidate) return;
    const slot = state.selection!.slot;
    const next = place(state);
    if (next === state) { tray.update(state, placementFit(state.game.board, candidate)); return; }
    placedSlot = slot;
    change(next);
    const { anchor, direction } = candidate.placement;
    if (!reduceMotion()) activeSettle = board.settle([anchor, neighbour(anchor, direction)]);
  }
  function clear(e: PointerEvent) {
    if (animating || !accepts(e)) return;
    if (e.type === 'pointercancel') mouseAimed = false;
    activePointer = null; change(board.snap(state, null));
  }
  function focus() { if (!animating) change(focusFootprint(state)); }
  const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  // Mouse selection can leave focus on the card, Rotate, or the page itself.
  // Hand off just the first plain arrow after aiming outside the island.
  function recoverAim(e: KeyboardEvent) {
    if (!mouseAimed || activePointer !== null || animating || !state.selection ||
        e.defaultPrevented || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || !arrows.includes(e.key)) return;
    const { anchor } = state.selection;
    if (anchor && isOnIsland(state.game.board, anchor)) return;
    const target = e.target;
    if (!(target instanceof HTMLElement) || target.isContentEditable) return;
    if (target !== document.body && !(tray.element.contains(target) &&
        target.matches('button.pod-card[aria-pressed="true"]:enabled, button.rotate:enabled'))) return;
    keydown(e);
    canvas.focus({ preventScroll: true });
  }
  function keydown(e: KeyboardEvent) {
    if (animating || !state.selection || e.altKey || e.ctrlKey || e.metaKey) return;
    if (arrows.includes(e.key)) {
      mouseAimed = false;
      e.preventDefault(); change(moveFootprint(state, e.key));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) { focus(); attemptPlacement(); }
    }
  }
  window.addEventListener('keydown', recoverAim);
  canvas.addEventListener('focus', focus);
  canvas.addEventListener('keydown', keydown);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointerleave', clear);
  canvas.addEventListener('pointercancel', clear);
  board.update(state);
  syncKeyboardAccess();
  tray.update(state, placementFit(state.game.board, ghost(state)));
  options.onChange?.(state);
  return { element: tray.element, shell: shell.element, get state() { return state; }, destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelSettle(); driver.dispose(); overlay?.destroy(); overlay = undefined;
    window.removeEventListener('keydown', recoverAim);
    canvas.removeEventListener('focus', focus); canvas.removeEventListener('keydown', keydown); restoreAttributes();
    canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointerleave', clear);
    canvas.removeEventListener('pointercancel', clear); tray.destroy(); shell.element.remove();
  } };
}
