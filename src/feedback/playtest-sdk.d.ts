// Types for the build-selected playtest SDK (see scripts/framebriar-sdk.mjs).
// Public builds resolve the virtual module to `sdk = null`.

/** True only in a verified private playtest build. Constant-folded so public builds drop the adapter. */
declare const __MOONMOSS_PRIVATE_FEEDBACK__: boolean;
/** Clean HEAD commit of a private build (report provenance only), otherwise null. */
declare const __MOONMOSS_BUILD_SHA__: string | null;

declare module 'virtual:moonmoss-playtest-sdk' {
  /** The pinned official SDK entry points, or null. Typed as FramebriarSdk in framebriar.ts. */
  export const sdk: unknown;
}
