export type Route =
  | { kind: 'play' }
  | { kind: 'board'; fixture: string }
  | { kind: 'evening'; fixture: string };

/** The plain URL (and any production URL) is the real game; debug routes are explicit, DEV-only query params. */
export function resolveRoute(search: string, dev: boolean, eveningFixtures: readonly string[]): Route {
  if (!dev) return { kind: 'play' };
  const params = new URLSearchParams(search);
  const evening = params.get('evening');
  if (evening && evening !== 'play' && eveningFixtures.includes(evening)) return { kind: 'evening', fixture: evening };
  if (evening === 'play') return { kind: 'play' };
  const board = params.get('board');
  return board === null ? { kind: 'play' } : { kind: 'board', fixture: board };
}
