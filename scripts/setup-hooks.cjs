const { spawnSync } = require('node:child_process');

function git(args) {
  return spawnSync('git', args, { encoding: 'utf8' });
}

// Source archives and systems without Git can still install dependencies.
const repo = git(['rev-parse', '--git-dir']);
if (repo.error || repo.status !== 0) {
  console.warn('Git repository unavailable; skipping hook setup. Run npm run verify before pushing.');
  process.exit(0);
}

// Read the effective value, including global and system configuration.
const current = git(['config', '--get', 'core.hooksPath']);
if (current.error || (current.status !== 0 && current.status !== 1)) {
  console.warn('Could not read core.hooksPath; leaving hook configuration unchanged. Run npm run verify before pushing.');
  process.exit(0);
}
if (current.status === 0) {
  const value = current.stdout.replace(/\r?\n$/, '');
  if (value !== '.githooks') {
    console.warn('Existing core.hooksPath preserved. Integrate .githooks/pre-push into your hooks or run npm run verify before pushing.');
  }
  process.exit(0);
}
const setup = git(['config', '--local', 'core.hooksPath', '.githooks']);
if (setup.error || setup.status !== 0) {
  console.warn('Could not configure hooks; run npm run verify before pushing.');
}
