// Private playtest feedback build guard (issue #68).
//
// Public/default builds: the virtual SDK module is `sdk = null`, `__MOONMOSS_PRIVATE_FEEDBACK__`
// is false so the adapter is dead code, and generateBundle fails the build if any SDK marker
// survives in the output.
//
// Private builds: set MOONMOSS_FRAMEBRIAR_SDK to an unmodified official package directory
// (built in /tmp by upstream scripts/build-sdk.mjs at the pinned tag). The directory is verified
// against scripts/framebriar-pin.json. Every SDK file is re-hashed as it is loaded, only pinned
// files may load, and any failure stops the build. It never falls back to a public build. Output
// goes to dist-private/ so a private bundle can't be published from dist/ by mistake.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SDK_ENV = 'MOONMOSS_FRAMEBRIAR_SDK';
export const VIRTUAL_SDK = 'virtual:moonmoss-playtest-sdk';
const RESOLVED_SDK = '\0' + VIRTUAL_SDK;
export const DEFAULT_PIN = join(dirname(fileURLToPath(import.meta.url)), 'framebriar-pin.json');
export const PRIVATE_OUT_DIR = 'dist-private';

// Anything that would show the integration (or its service) in a public bundle. Private feedback
// UI uses the reserved `playtest-feedback` prefix for its classes, IDs and CSS file, so leaked panel
// markup or CSS fails the build too.
export const PUBLIC_MARKERS = Object.freeze([
  /framebriar/i, /azurewebsites\.net/i, /\/v1\/access\//, /\/v1\/reports/,
  /createPlaytestAccess/, /createDurableFeedback/, /prepareLocalFeedback/, /playtest-access/i,
  /moonmoss-playtest-sdk/, /playtest-feedback/i,
]);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function loadPin(path = DEFAULT_PIN) {
  const pin = JSON.parse(readFileSync(path, 'utf8'));
  if (typeof pin.package !== 'string' || typeof pin.version !== 'string' || !/^[0-9a-f]{40}$/.test(pin.commit) ||
      !pin.files || typeof pin.files !== 'object' || !pin.entries) throw new Error('Invalid playtest SDK pin');
  for (const [rel, hash] of Object.entries(pin.files)) {
    if (isAbsolute(rel) || rel.split('/').includes('..') || !/^[0-9a-f]{64}$/.test(hash)) throw new Error(`Invalid pin entry ${rel}`);
  }
  for (const rel of Object.values(pin.entries)) if (!(rel in pin.files)) throw new Error(`Pin entry ${rel} is not pinned`);
  return pin;
}

// Returns the real path of a verified package directory, or throws with every mismatch.
export function verifySdkDir(dir, pin = loadPin()) {
  if (typeof dir !== 'string' || !isAbsolute(dir)) throw new Error(`${SDK_ENV} must be an absolute path`);
  let root;
  try { root = realpathSync(dir); if (!statSync(root).isDirectory()) throw new Error(); }
  catch { throw new Error(`${SDK_ENV} is not a readable directory`); }
  const problems = [];
  for (const [rel, expected] of Object.entries(pin.files)) {
    const path = join(root, ...rel.split('/'));
    try {
      if (realpathSync(path) !== path) { problems.push(`${rel} is a link`); continue; }
      const actual = sha256(readFileSync(path));
      if (actual !== expected) problems.push(`${rel} hash ${actual} does not match pin`);
    } catch { problems.push(`${rel} is missing`); }
  }
  if (!problems.length) {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    if (pkg.name !== pin.package || pkg.version !== pin.version) problems.push(`package is ${pkg.name}@${pkg.version}`);
  }
  if (problems.length) throw new Error(`Playtest SDK does not match ${pin.package}@${pin.version} pin:\n  ${problems.join('\n  ')}`);
  return root;
}

// Reads one SDK file for bundling, re-checking its hash at the moment it is used.
export function readPinnedFile(root, pin, id) {
  const rel = relative(root, id).split(sep).join('/');
  const expected = pin.files[rel];
  if (!expected || rel.startsWith('../')) throw new Error(`Unpinned playtest SDK module: ${rel}`);
  const bytes = readFileSync(id);
  if (sha256(bytes) !== expected) throw new Error(`Playtest SDK module changed after verification: ${rel}`);
  return bytes.toString('utf8');
}

export function findPublicMarkers(text) {
  return PUBLIC_MARKERS.filter((marker) => marker.test(text)).map(String);
}

// Report provenance only: HEAD when the tree is clean, otherwise null (unknown).
export function cleanHeadSha(cwd) {
  try {
    const run = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const head = run('rev-parse', 'HEAD');
    return /^[0-9a-f]{40}$/.test(head) && run('status', '--porcelain') === '' ? head : null;
  } catch { return null; }
}

export function virtualSdkSource(root, pin) {
  if (!root) return 'export const sdk = null;\n';
  const at = (rel) => JSON.stringify(join(root, ...rel.split('/')));
  return [
    `import { createPlaytestAccess, supportedPlaytestOrigin } from ${at(pin.entries.playtestAccess)};`,
    `import { createDurableFeedback } from ${at(pin.entries.durableFeedback)};`,
    `import { prepareLocalFeedback } from ${at(pin.entries.localExport)};`,
    'export const sdk = Object.freeze({ createPlaytestAccess, supportedPlaytestOrigin, createDurableFeedback, prepareLocalFeedback });',
    '',
  ].join('\n');
}

export function playtestSdkPlugin({ env = process.env, pinPath = DEFAULT_PIN, cwd = process.cwd() } = {}) {
  const requested = env[SDK_ENV];
  const pin = requested ? loadPin(pinPath) : null;
  const root = requested ? verifySdkDir(requested, pin) : null;
  const inSdk = (id) => root !== null && id.startsWith(root + sep);
  return {
    name: 'moonmoss-playtest-sdk',
    enforce: 'pre',
    config() {
      return {
        define: {
          __MOONMOSS_PRIVATE_FEEDBACK__: JSON.stringify(root !== null),
          __MOONMOSS_BUILD_SHA__: JSON.stringify(root !== null ? cleanHeadSha(cwd) : null),
        },
        ...(root !== null ? {
          build: { outDir: PRIVATE_OUT_DIR },
          server: { fs: { allow: [resolve(cwd), root] } },
        } : {}),
      };
    },
    resolveId(id) {
      return id === VIRTUAL_SDK ? RESOLVED_SDK : null;
    },
    load(id) {
      if (id === RESOLVED_SDK) return virtualSdkSource(root, pin);
      const file = id.split('?')[0];
      if (inSdk(file)) {
        try { return readPinnedFile(root, pin, file); } catch (error) { this.error(error.message); }
      }
      return null;
    },
    // order 'post': runs after Vite's own generateBundle hooks have emitted index.html and CSS,
    // so the guard sees every public file, not just JS chunks.
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        if (root !== null) return;
        const found = [];
        for (const item of Object.values(bundle)) {
          const text = item.type === 'chunk' ? item.code : typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('latin1');
          const markers = findPublicMarkers(text);
          if (markers.length) found.push(`${item.fileName}: ${markers.join(', ')}`);
        }
        if (found.length) this.error(`Public build contains playtest feedback markers:\n  ${found.join('\n  ')}`);
      },
    },
  };
}
