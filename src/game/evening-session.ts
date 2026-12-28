import { eveningController, focusFootprint, moveFootprint, ghost, place, select, undoPlacement, type EveningController } from './evening-controller';
import { isOnIsland } from '../rules/board';
import { hexEquals, hexKey, type Hex } from '../rules/hex';
import { podFootprint } from '../rules/pods';
import { createDriftTray } from './drift-tray';
import { createFirstRunShell } from './first-run-shell';
import { chosenSummary, createHomePicker, homePickerModel, nightfallGate, reconcileHome } from './home-picker';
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
    settle(hexes: readonly Hex[], options?: { onFinish?: () => void }): { cancel(): void };
    addNightfallOverlay?(view: Container): void;
    /** Optional home markers for choose-settlement islands. */
    setHomes?(candidates: readonly Hex[], chosen: Hex | null, glow?: boolean): void;
    homeAt?(global: { x: number; y: number } | null): Hex | null;
  }, options: { clock?: MotionClock<number>; reducedMotion?: () => boolean;
    onMotion?: (active: boolean) => void;
    /** Called after every authoritative state change (and once at mount) so other views can follow the rules state. */
    onChange?: (state: EveningController, message?: string) => void } = {}) {
  let state = initial;
  const originalCursor = canvas.style.cursor;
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
      options.onMotion?.(false);
      state = eveningController(frame.plan.finalState);
      board.update(state); shell.update(state); syncKeyboardAccess(); tray.setBusy(false); tray.update(state, message ?? 'Nightfall complete.');
      refreshHomes();
      restoreHomeFocus();
      if (!destroyed) options.onChange?.(state, message);
    } else if (message) tray.update(state, message);
  });
  function reduceMotion() {
    return skipping || (options.reducedMotion?.() ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches));
  }
  function nightfall() {
    if (destroyed || animating) return;
    const gate = nightfallGate(state.game, home);
    if (!gate.ok) {
      // A missing choice is explained and handed to the picker; other refusals stay as quiet as before.
      if (homePickerModel(state.game)?.required) refreshHomes(true);
      return;
    }
    // Remember whether the player was working in the picker, to hand focus back once the night turns.
    returnFocus = !!homePickerModel(state.game) && picker.contains(document.activeElement);
    const plan = planNightfall(state.game, gate.home);
    cancelSettle(); activePointer = null; animating = true; syncKeyboardAccess(); tray.setBusy(true); refreshHomes();
    options.onMotion?.(true);
    overlay = createNightfallOverlay(state.game.residents); board.addNightfallOverlay?.(overlay.view);
    driver.start(plan, reduceMotion());
  }
  // One authoritative home choice, owned here. It lives only while it is still an eligible home on the
  // same board and night, so Undo, replanting, Nightfall and remounting all start with nothing chosen.
  let home: Hex | null = null, homeBoard = state.game.board, homeNight = state.game.night, focusHomes = false;
  const statusId = `garden-placement-status-${++boardStatusId}`;
  const picker = createHomePicker({ onChoose: choose, onNightfall: nightfall, statusId });
  function choose(at: Hex) {
    if (destroyed || animating) return;
    const next = reconcileHome(homePickerModel(state.game), at);
    if (!next) { refreshHomes(); return; }
    if (home && hexEquals(home, next)) return;
    home = next;
    refreshHomes();
  }
  /** After Nightfall from the picker: first pod to plant, or the first home / Nightfall if nothing fits. Never otherwise. */
  let returnFocus = false;
  function restoreHomeFocus() {
    const wanted = returnFocus; returnFocus = false;
    if (!wanted || destroyed || state.game.phase !== 'evening') return;
    if (homePickerModel(state.game)) picker.focus();
    else tray.element.querySelector<HTMLButtonElement>('button.pod-card:enabled')?.focus();
  }
  function setCursor(overHome: boolean) { canvas.style.cursor = overHome ? 'pointer' : originalCursor; }
  /** Re-sync the picker and board markers. Never moves focus unless asked. */
  let homesKey = '';
  function refreshHomes(focus = false) {
    if (state.game.board !== homeBoard || state.game.night !== homeNight) { home = null; homeBoard = state.game.board; homeNight = state.game.night; }
    const model = homePickerModel(state.game);
    home = reconcileHome(model, home);
    // Aim ticks leave every input here unchanged: skip rebuilding the summary and the board markers then.
    const key = `${model?.signature ?? ''}|${home ? hexKey(home) : ''}|${animating}`;
    if (key !== homesKey) {
      homesKey = key;
      picker.update(model, home, { busy: animating, summary: model && home ? chosenSummary(state.game, model, home) : '' });
      board.setHomes?.(model && !animating ? model.homes.map(h => h.at) : [], home, model?.reason === 'no-fit');
      tray.setHomeChosen(!!home);
      if (!model || animating) setCursor(false);
    }
    // A keyboard plant hands focus to the picker even with no eligible home (its own Nightfall is the fallback),
    // because restoring the canvas's default tabindex would otherwise drop it.
    if (!!model && !home && (focus || focusHomes)) picker.focus();
    focusHomes = false;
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
  tray.element.querySelector('[role=status]')!.id = statusId;
  function change(next: EveningController, message?: string) {
    if (next === state && !message) return;
    if (next.selection?.pod !== state.selection?.pod) mouseAimed = false;
    state = next;
    board.update(state);
    shell.update(state);
    syncKeyboardAccess();
    tray.update(state, message ?? placementFit(state.game.board, ghost(state)));
    refreshHomes();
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
    setCursor(!!homePickerModel(state.game)?.required && !!board.homeAt?.(point(e)));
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
    // Once planted (or when nothing fits) a click on a marked home chooses it, in place of planting.
    const candidate = homePickerModel(state.game)?.required ? board.homeAt?.(point(e)) : null;
    if (candidate) { choose(candidate); return; }
    attemptPlacement();
  }
  function attemptPlacement(byKeyboard = false) {
    const candidate = ghost(state);
    if (!candidate) return;
    const slot = state.selection!.slot;
    const next = place(state);
    if (next === state) { tray.update(state, placementFit(state.game.board, candidate)); return; }
    placedSlot = slot;
    focusHomes = byKeyboard;
    change(next);
    if (!reduceMotion()) {
      options.onMotion?.(true);
      activeSettle = board.settle(podFootprint(candidate.placement)!.map(f => f.hex), { onFinish: () => options.onMotion?.(false) });
    }
  }
  function clear(e: PointerEvent) {
    if (animating || !accepts(e)) return;
    if (e.type === 'pointercancel') mouseAimed = false;
    setCursor(false);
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
      if (!e.repeat) { focus(); attemptPlacement(true); }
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
  refreshHomes();
  options.onChange?.(state);
  return { element: tray.element, homes: picker.element, shell: shell.element, get state() { return state; }, get home() { return home; }, destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelSettle(); setCursor(false); driver.dispose(); overlay?.destroy(); overlay = undefined;
    window.removeEventListener('keydown', recoverAim);
    canvas.removeEventListener('focus', focus); canvas.removeEventListener('keydown', keydown); restoreAttributes();
    canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointerleave', clear);
    canvas.removeEventListener('pointercancel', clear); tray.destroy(); picker.destroy(); board.setHomes?.([], null); shell.element.remove();
  } };
}
