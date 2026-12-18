import type { Application } from 'pixi.js';

/** CSS viewports up to this area keep the display's native pixel ratio (1440x900 is 1.3M, 1920x1200 is 2.3M). */
export const NATIVE_CSS_AREA = 2_500_000;
/** Above that area the WebGL backing store targets this many physical pixels. */
export const LARGE_BACKING_PIXELS = 1_800_000;
/** The floor keeps a very large viewport from dropping to an unreadable backing store. */
export const MIN_RESOLUTION = 0.5;

/** Pixi resolution (backing pixels per CSS pixel) for a CSS viewport and device pixel ratio. */
export function backingResolution(cssWidth: number, cssHeight: number, dpr: number): number {
  const native = dpr > 0 ? dpr : 1, area = cssWidth * cssHeight;
  if (!(area > NATIVE_CSS_AREA)) return native;
  return Math.min(native, Math.max(MIN_RESOLUTION, Math.sqrt(LARGE_BACKING_PIXELS / area)));
}

/**
 * The canvas CSS box is owned by the stylesheet (`#stage canvas`, 100%), so Pixi's autoDensity stays
 * off: it would write the rounded backing size divided by a fractional resolution as CSS pixels.
 * Replaces the Application's window-resize step so the viewport size and resolution change in one
 * renderer.resize call and one render. Pixi's own resize plugin keeps listening to window resize
 * (browser zoom changes devicePixelRatio through it); this only swaps what it calls.
 */
export function fitBackingToWindow(app: Application) {
  app.resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    app.renderer.resize(w, h, backingResolution(w, h, window.devicePixelRatio));
    app.render();
  };
  // Moving the window to another display changes the ratio without a resize event.
  const watch = () => {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener('change', () => { app.resize(); watch(); }, { once: true });
  };
  watch();
}
