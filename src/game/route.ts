export type Route =
  | { kind: 'play'; autostart: boolean }
  | { kind: 'board'; fixture: string }
  | { kind: 'evening'; fixture: string };

const START: Route = { kind: 'play', autostart: false };

/**
 * Every URL is the real game (Start screen) unless this is a DEV build AND `?debug=1` is present.
 * Production ignores search and hash entirely; the hash is never read in any build.
 */
export function resolveRoute(search: string, dev: boolean, eveningFixtures: readonly string[]): Route {
  if (!dev) return START;
  const params = new URLSearchParams(search);
  if (params.get('debug') !== '1') return START;
  const evening = params.get('evening');
  if (evening === 'play') return { kind: 'play', autostart: true };
  if (evening && eveningFixtures.includes(evening)) return { kind: 'evening', fixture: evening };
  const board = params.get('board');
  return board === null ? START : { kind: 'board', fixture: board };
}
