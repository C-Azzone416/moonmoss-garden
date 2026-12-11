/** A service game binding approved for live enrollment from a private playtest build. */
export interface FramebriarBinding {
  /** Service game identifier (`[a-z0-9-]{1,60}`), as registered with the feedback service. */
  readonly gameId: string;
  /** Exact page origins (scheme://host[:port]) the service authorizes for this game. */
  readonly origins: readonly string[];
}

/**
 * The only binding that may reach the real feedback service. It stays null, so builds are
 * export-only, until all of these are verified and recorded on issue #68:
 * - the game's exact service identifier;
 * - the private playtest host's exact authorized origin;
 * - the service's readiness.
 *
 * Never fill this from environment variables, URL parameters or test fixtures.
 */
export const APPROVED_FRAMEBRIAR_BINDING: FramebriarBinding | null = null;

/** Local label written into exported notes. It's file metadata only and never sent anywhere. */
export const EXPORT_GAME_ID = 'moonmoss-garden';
