import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths so the same build works on GitHub Pages or any static host.
  base: './',
  server: { port: 5175, open: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as never);
