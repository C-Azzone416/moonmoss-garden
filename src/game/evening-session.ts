import { ghost, place, select, undoPlacement, type EveningController } from './evening-controller';
import { neighbour, type Hex } from '../rules/hex';
import { createDriftTray } from './drift-tray';

/** Owns the controller and all listeners for one mounted play session. */
export function createEveningSession(initial: EveningController, canvas: HTMLCanvasElement,
  screen: { width: number; height: number }, board: {
    snap(state: EveningController, point: { x: number; y: number } | null): EveningController;
    update(state: EveningController): void;
    settle(hexes: readonly [Hex, Hex]): { cancel(): void };
  }) {
  let state = initial;
  let activeSettle: { cancel(): void } | undefined;
  let destroyed = false;
  function cancelSettle() { activeSettle?.cancel(); activeSettle = undefined; }
  let placedSlot: number | null = null;
  let activePointer: number | null = null;
  const tray = createDriftTray(state, next => change(next), () => {
    const restored = undoPlacement(state);
    if (restored === state || placedSlot === null) return;
    change(select(restored, placedSlot), 'Placement undone. Choose where to plant.');
    placedSlot = null;
  });
  function change(next: EveningController, message?: string) {
    if (next === state && !message) return;
    cancelSettle();
    state = next;
    board.update(state);
    tray.update(state, message);
  }
  function point(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return { x: (e.clientX - rect.left) * screen.width / rect.width,
      y: (e.clientY - rect.top) * screen.height / rect.height };
  }
  function accepts(e: PointerEvent) { return activePointer === null ? e.pointerType === 'mouse' : e.pointerId === activePointer; }
  function move(e: PointerEvent) { if (accepts(e)) change(board.snap(state, point(e))); }
  function down(e: PointerEvent) {
    if (e.button !== 0 || activePointer !== null) return;
    activePointer = e.pointerId;
    move(e);
  }
  function up(e: PointerEvent) {
    if (activePointer !== e.pointerId) return;
    activePointer = null;
    const candidate = ghost(state);
    if (!candidate) return;
    const slot = state.selection!.slot;
    const next = place(state);
    if (next === state) { tray.update(state, 'Cannot plant here. Choose an open place on the island.'); return; }
    placedSlot = slot;
    change(next, 'Pod planted. Undo is available.');
    const { anchor, direction } = candidate.placement;
    activeSettle = board.settle([anchor, neighbour(anchor, direction)]);
  }
  function clear(e: PointerEvent) {
    if (!accepts(e)) return;
    activePointer = null; change(board.snap(state, null));
  }
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointerleave', clear);
  canvas.addEventListener('pointercancel', clear);
  board.update(state);
  return { element: tray.element, get state() { return state; }, destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelSettle();
    canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointerleave', clear);
    canvas.removeEventListener('pointercancel', clear); tray.destroy();
  } };
}
