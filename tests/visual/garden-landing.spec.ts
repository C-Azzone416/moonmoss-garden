import { expect, test } from '@playwright/test';
import { CRITTER_ART } from '../../src/game/critter-art';
import { PALETTE } from '../../src/game/palette';
import { legalPlacements, podFootprint, preview } from '../../src/rules';
import { pointAt } from './board-point';
import { routeFor } from './garden-oracle';
import { openGarden } from './garden-open';
import { finishNight, replayRoute } from './garden-route';
import { sampleDiscs, shoot } from './render-evidence';

test.use({ reducedMotion: 'reduce' });
test('generated pod renders distinct chime and landing cues through rotation, Undo and Nightfall', async ({ page }) => {
  test.slow();
  const route = routeFor('large', 17);
  const choices = route.nights.flatMap((night, index) => night.before.drift.pods.flatMap((pod, slot) => {
    if (![...pod.halves, ...(pod.extension ? [pod.extension.cell] : [])].some(c => c.chime)) return [];
    return legalPlacements(night.before.board, pod).flatMap(placement => {
      const forecast = preview(night.before, slot, placement);
      return forecast.visitor.status === 'settled' ? [{ index, slot, pod, placement, home: forecast.visitor.at, kind: night.before.island.visitors[index].kind }] : [];
    });
  }));
  expect(choices.length).toBeGreaterThan(0);
  const { index, slot, placement, home, kind } = choices[0];
  await openGarden(page, 'large');
  await replayRoute(page, route.steps.slice(0, index), {}, undefined, 8);
  const footprint = podFootprint(placement)!;
  const chime = footprint.find(f => f.cell.chime)!.hex, plain = footprint.find(f => !f.cell.chime)?.hex;
  const probes = [{ ...(await pointAt(page, true, home.q, home.r)), color: CRITTER_ART[kind].backing },
    { ...(await pointAt(page, true, chime.q, chime.r)), color: PALETTE.chime },
    ...(plain ? [{ ...(await pointAt(page, true, plain.q, plain.r)), color: PALETTE.chime }] : [])];
  const marks = async () => (await sampleDiscs(page, await shoot(page), probes.map(p => ({ ...p, r: 34 })), PALETTE.ink, PALETTE.cream)).map(s => s.match > 15);
  const point = await pointAt(page, true, placement.anchor.q, placement.anchor.r);
  const card = page.locator('.pod-card').nth(slot);
  await card.click();
  await expect(card.locator('> .chime-key')).toHaveCount(1);
  for (let turn = 0; turn < placement.direction; turn++) await page.keyboard.press('r');
  await page.mouse.move(point.x, point.y);
  await expect(page.locator('canvas')).toHaveAccessibleDescription(/This pod fits/);
  const shown = [true, true, ...(plain ? [false] : [])];
  await expect.poll(marks).toEqual(shown);
  await page.mouse.click(point.x, point.y);
  await expect.poll(marks).toEqual([false, true, ...(plain ? [false] : [])]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(marks).toEqual([false, false, ...(plain ? [false] : [])]);
  for (let turn = 0; turn < placement.direction; turn++) await page.keyboard.press('r');
  await page.mouse.move(point.x, point.y);
  await expect.poll(marks).toEqual(shown);
  await page.mouse.click(point.x, point.y);
  await finishNight(page, { slot, home });
  await expect.poll(marks).toEqual(shown);
});
