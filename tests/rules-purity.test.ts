import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('../src/rules/**/*.ts', { query: '?raw', import: 'default', eager: true });

describe('rules package stays pure', () => {
  it('has files to check', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(0);
  });

  it('imports only other rules files', () => {
    for (const [file, source] of Object.entries(sources)) {
      const imports = [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const spec of imports) expect(spec, `${file} imports ${spec}`).toMatch(/^\.\.?\//);
    }
  });
});
