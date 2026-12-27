import { defineConfig } from 'vite';
import { playtestSdkPlugin } from './scripts/framebriar-sdk.mjs';

export default defineConfig({
  // Relative asset paths so the same build works on GitHub Pages or any static host.
  base: './',
  // Public builds omit playtest feedback. MOONMOSS_FRAMEBRIAR_SDK selects a pinned private build.
  plugins: [playtestSdkPlugin()],
  server: { port: 5175, open: false },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as never);
