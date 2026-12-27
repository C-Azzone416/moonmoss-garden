// @ts-nocheck -- exercises the Node-side Vite plugin (scripts/framebriar-sdk.mjs).
import { cpSync, mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  findPublicMarkers, loadPin, playtestSdkPlugin, readPinnedFile, SDK_ENV, verifySdkDir, virtualSdkSource,
} from '../../scripts/framebriar-sdk.mjs';

// Exactly the SDK adapter files. The private UI chunk, its CSS and capture UI are checked by the bundle guard.
const adapterSources = import.meta.glob(
  ['../../src/feedback/framebriar.ts', '../../src/feedback/framebriar-binding.ts', '../../src/feedback/playtest-sdk.d.ts'],
  { query: '?raw', import: 'default', eager: true },
);
const sdkDir = process.env[SDK_ENV] || null;
const failer = { error(message) { throw new Error(message); } };

describe('playtest SDK pin', () => {
  const pin = loadPin();

  it('pins the exact official release and a closure with no telemetry, capture or settings UI', () => {
    expect(pin).toMatchObject({ package: '@masra91/framebriar', version: '0.10.0', tag: 'v0.10.0', commit: '72af7f8aa7a8e3b9333b9b673828acccaed47c90' });
    const files = Object.keys(pin.files);
    expect(files).toHaveLength(11);
    for (const file of files) expect(file).not.toMatch(/telemetry|replay|capture|settings|screenshot|invitation-entry|otel|index\.mjs|node\//);
  });

  it('adapter source imports only the virtual SDK and its own binding', () => {
    expect(Object.keys(adapterSources)).toHaveLength(3);
    for (const [file, source] of Object.entries(adapterSources)) {
      const imports = [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const spec of imports) expect(spec, `${file} imports ${spec}`).toMatch(/^(virtual:moonmoss-playtest-sdk|\.\/framebriar-binding)$/);
      expect(source, file).not.toMatch(/captureDiagnostics|createTelemetry|correlationContext|captureStream|getDisplayMedia|toBlob\(/);
      expect(source, file).not.toMatch(/import\.meta\.env\.|process\.env|location\.search|URLSearchParams/);
    }
  });

  it('public builds get a null SDK module', () => {
    expect(virtualSdkSource(null, pin)).toBe('export const sdk = null;\n');
  });

  it('fails closed instead of falling back when the requested SDK is missing or wrong', () => {
    expect(() => playtestSdkPlugin({ env: { [SDK_ENV]: 'relative/path' } })).toThrow(/absolute/);
    expect(() => playtestSdkPlugin({ env: { [SDK_ENV]: join(tmpdir(), 'no-such-moonmoss-sdk') } })).toThrow(/readable directory/);
    const empty = mkdtempSync(join(tmpdir(), 'moonmoss-sdk-empty-'));
    try { expect(() => verifySdkDir(empty, pin)).toThrow(/missing/); } finally { rmSync(empty, { recursive: true, force: true }); }
  });
});

describe('public omit guard', () => {
  it('detects SDK and service markers', () => {
    expect(findPublicMarkers('const a = 1; export { a };')).toEqual([]);
    for (const text of ['x.azurewebsites.net/api', 'fetch(`${e}/v1/access/redeem`)', 'createPlaytestAccess(', 'framebriar-enrollment-v2', 'virtual:moonmoss-playtest-sdk', '.playtest-feedback-panel{display:grid}', 'id="playtest-feedback-export"']) {
      expect(findPublicMarkers(text), text).not.toEqual([]);
    }
  });

  it('fails a public bundle that contains a marker, in code or assets', () => {
    const plugin = playtestSdkPlugin({ env: {} });
    expect(plugin.generateBundle.order).toBe('post'); // after Vite emits index.html and CSS
    expect(() => plugin.generateBundle.handler.call(failer, {}, { 'a.js': { type: 'chunk', fileName: 'a.js', code: 'ok' } })).not.toThrow();
    expect(() => plugin.generateBundle.handler.call(failer, {}, { 'a.js': { type: 'chunk', fileName: 'a.js', code: '"/v1/reports"' } })).toThrow(/a\.js/);
    expect(() => plugin.generateBundle.handler.call(failer, {}, { 'x.html': { type: 'asset', fileName: 'x.html', source: new TextEncoder().encode('Framebriar') } })).toThrow(/x\.html/);
    expect(() => plugin.generateBundle.handler.call(failer, {}, { 'index.html': { type: 'asset', fileName: 'index.html', source: '<div class="playtest-feedback-panel"></div>' } })).toThrow(/index\.html/);
    expect(() => plugin.generateBundle.handler.call(failer, {}, { 'assets/a.css': { type: 'asset', fileName: 'assets/a.css', source: '.playtest-feedback-panel{}' } })).toThrow(/a\.css/);
  });

  it('defines the private flag false for public builds', () => {
    const config = playtestSdkPlugin({ env: {} }).config();
    expect(config.define).toEqual({ __MOONMOSS_PRIVATE_FEEDBACK__: 'false', __MOONMOSS_BUILD_SHA__: 'null' });
    expect(config.build).toBeUndefined();
  });
});

describe.skipIf(sdkDir === null)('verified private SDK directory', () => {
  const pin = loadPin();

  it('accepts the official package and loads only pinned files', () => {
    const root = verifySdkDir(sdkDir, pin);
    expect(readPinnedFile(root, pin, join(root, 'adapters/browser/playtest-access.mjs'))).toContain('createPlaytestAccess');
    expect(() => readPinnedFile(root, pin, join(root, 'adapters/browser/telemetry.mjs'))).toThrow(/Unpinned/);
    const plugin = playtestSdkPlugin({ env: { [SDK_ENV]: sdkDir } });
    expect(plugin.config()).toMatchObject({ define: { __MOONMOSS_PRIVATE_FEEDBACK__: 'true' }, build: { outDir: 'dist-private' } });
    expect(() => plugin.load.call(failer, join(root, 'adapters/browser/telemetry.mjs'))).toThrow(/Unpinned/);
    expect(plugin.load.call(failer, '\0virtual:moonmoss-playtest-sdk')).toContain(join(root, 'adapters/browser/durable-feedback.mjs'));
  });

  it('rejects a modified copy and a file changed after verification', () => {
    const copy = mkdtempSync(join(tmpdir(), 'moonmoss-sdk-tamper-'));
    try {
      cpSync(sdkDir, copy, { recursive: true });
      const root = verifySdkDir(copy, pin);
      appendFileSync(join(copy, 'adapters/browser/queue.mjs'), '\n// changed\n');
      expect(() => readPinnedFile(root, pin, join(root, 'adapters/browser/queue.mjs'))).toThrow(/changed after verification/);
      expect(() => verifySdkDir(copy, pin)).toThrow(/queue\.mjs hash/);
      cpSync(sdkDir, copy, { recursive: true });
      writeFileSync(join(copy, 'package.json'), '{"name":"@masra91/framebriar","version":"9.9.9"}');
      expect(() => verifySdkDir(copy, pin)).toThrow(/package\.json hash/);
    } finally { rmSync(copy, { recursive: true, force: true }); }
  });
});

describe('bundled output', () => {
  const bundle = async (env) => {
    const { build } = await import('vite');
    const output = await build({
      configFile: false, logLevel: 'silent', root: process.cwd(),
      plugins: [playtestSdkPlugin({ env })],
      build: { write: false, modulePreload: false, rollupOptions: { input: join(process.cwd(), 'tests/feedback/fixtures/public-entry.ts') } },
    });
    return (Array.isArray(output) ? output : [output]).flatMap((o) => o.output).map((o) => (o.type === 'chunk' ? o.code : String(o.source))).join('\n');
  };

  it('a public build of the adapter entry contains no SDK or adapter markers', async () => {
    const code = await bundle({});
    expect(findPublicMarkers(code)).toEqual([]);
    expect(code).not.toMatch(/mock transport|enrollmentState|pagehide|synthetic/);
  }, 60000);

  it.skipIf(sdkDir === null)('a private build bundles the pinned SDK (positive control)', async () => {
    const code = await bundle({ [SDK_ENV]: sdkDir });
    expect(findPublicMarkers(code)).not.toEqual([]);
    expect(code).not.toMatch(/feedback\.submitted|captureConsole|frame_time/); // no telemetry modules
  }, 60000);
});
