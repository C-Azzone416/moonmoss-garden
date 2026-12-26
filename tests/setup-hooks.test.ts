// @ts-nocheck
import { test, expect } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const script = resolve('scripts/setup-hooks.cjs');
const node = process.execPath;

test.each([
  { scenario: 'without an injected override', inherited: {} },
  { scenario: 'with an inherited hook path override', inherited: {
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'core.hooksPath',
    GIT_CONFIG_VALUE_0: '/inherited/hooks',
  } },
])('hook setup preserves effective configuration $scenario and tolerates missing Git', ({ inherited }) => {
  const dir = mkdtempSync(join(tmpdir(), 'hooks-test-'));
  const env = { ...process.env, ...inherited, HOME: dir, XDG_CONFIG_HOME: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'global') };
  for (const key of Object.keys(env)) {
    if (/^GIT_CONFIG_(?:COUNT|(?:KEY|VALUE)_\d+)$/.test(key)) delete env[key];
  }
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  delete env.GIT_PREFIX;
  const run = (cmd, args, extra = {}) => spawnSync(cmd, args, { cwd: dir, env: { ...env, ...extra }, encoding: 'utf8' });
  const git = (...args) => run('git', args);
  const setup = (extra = {}) => run(node, [script], extra);
  try {
    expect(setup().status).toBe(0);
    expect(setup({ PATH: '' }).status).toBe(0);
    expect(git('init', '-q').status).toBe(0);
    expect(setup().status).toBe(0);
    expect(git('config', '--local', '--get', 'core.hooksPath').stdout.trim()).toBe('.githooks');
    const config = join(dir, '.git', 'config');
    const installed = readFileSync(config);
    expect(setup().status).toBe(0);
    expect(readFileSync(config)).toEqual(installed);
    git('config', '--local', 'core.hooksPath', 'custom hooks');
    const before = readFileSync(config);
    expect(setup().stderr).toContain('Existing core.hooksPath preserved');
    expect(readFileSync(config)).toEqual(before);
    expect(git('config', '--get', 'core.hooksPath').stdout.trim()).toBe('custom hooks');
    git('config', '--local', '--unset', 'core.hooksPath');
    git('config', '--global', 'core.hooksPath', '/custom/global');
    expect(setup().status).toBe(0);
    expect(git('config', '--get', 'core.hooksPath').stdout.trim()).toBe('/custom/global');
    expect(git('config', '--local', '--get', 'core.hooksPath').status).toBe(1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
