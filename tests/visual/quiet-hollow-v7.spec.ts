import { test } from '@playwright/test';
import { driveNight, type V7Step } from './v7-route';

/**
 * Focused v7 Quiet Hollow scaffold. Skipped until the copy base and authored certificates land:
 * routes, offered IDs, aims, turns, homes, seeds and scores must come from the certificates, never from here.
 * See docs/v7-browser-migration-plan.md for the per-spec mapping.
 */
const ROUTES: Record<string, readonly V7Step[]> = {
  // TODO(certificates): deal id -> certified route (take/anchor/direction/home; no-fit nights omit take).
};

for (const [id, route] of Object.entries(ROUTES)) {
  test(`v7 ${id}: certified route reaches Dawn with the certified score`, async ({ page }) => {
    await page.goto('/');
    // TODO(copy base): select deal + start; then:
    for (const step of route) await driveNight(page, step);
    // TODO(certificates): assert Dawn total/stars from the certificate.
  });
}
