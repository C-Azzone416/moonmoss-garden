import { test, expect, type Page } from '@playwright/test';

// Mounts the panel against a synthetic in-page port: no SDK, no network, no real sends.
async function mount(page: Page, init: Record<string, unknown> = {}) {
  await page.goto('/');
  await page.evaluate(async (init) => {
    const path = '/src/feedback/playtest-feedback-panel.ts';
    const { mountFeedbackPanel } = await import(/* @vite-ignore */ path);
    const st = { connectAvailable: true, connected: false, expired: false, enrolled: false, notice: null, busy: false, queued: 0, held: 0, ...init };
    const ls = new Set<() => void>(), rs = new Set<() => void>();
    const log: { sends: unknown[]; connects: string[]; disposed: number; captures: number; hang: boolean } = { sends: [], connects: [], disposed: 0, captures: 0, hang: false };
    const port = {
      status: () => ({ ...st }), subscribe: (l: () => void) => { ls.add(l); return () => ls.delete(l); },
      connect: async (i: string) => { log.connects.push(i); if (i === 'bad') throw new Error('secret-detail'); st.connected = true; st.expired = false; ls.forEach(l => l()); },
      disconnect: async () => { st.connected = false; ls.forEach(l => l()); },
      send: async (n: string, p: Blob | null) => { if (log.hang) await new Promise(() => {}); log.sends.push([n, !!p]); },
      exportNote: async (n: string) => ({ blob: new Blob([JSON.stringify({ n })]), name: 'note.json' }),
      onReceived: (l: () => void) => { rs.add(l); return () => rs.delete(l); },
      dispose: () => { log.disposed++; },
    };
    const panel = mountFeedbackPanel(document.body, port, { capture: async () => { log.captures++; return new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }); } });
    Object.assign(window, { __fb: { st, ls, rs, log, panel } });
  }, init);
}
const state = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { __fb: { log: unknown } }; return JSON.parse(JSON.stringify(w.__fb.log));
});

test('connect clears invitation at once and shows fixed statuses', async ({ page }) => {
  await mount(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const dlg = page.getByRole('dialog', { name: 'Settings' });
  await expect(dlg.getByText('Not connected.')).toBeVisible();
  const input = dlg.getByLabel('Invitation');
  await input.fill('bad');
  await dlg.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(input).toHaveValue('');
  await expect(dlg.getByText('Could not connect. Check the invitation and try again.')).toBeVisible();
  await expect(dlg).not.toContainText('secret-detail');
  await input.fill('synthetic-invite');
  await dlg.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(dlg.getByText('Connected. Notes you send')).toBeVisible();
  await dlg.getByRole('button', { name: 'Disconnect', exact: true }).click();
  await expect(dlg.getByText('Not connected.')).toBeVisible();
  await dlg.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
});

test('export-only and expired states', async ({ page }) => {
  await mount(page, { connectAvailable: false });
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText('Sending is not set up on this device')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Feedback' }).click();
  await page.getByLabel('Your note').fill('hello');
  await expect(page.getByText('text only', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeHidden();
  await expect(page.getByLabel('Include a picture of the game board')).toBeHidden();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download note (JSON)' }).click();
  expect((await download).suggestedFilename()).toBe('note.json');
});

test('expired invitation blocks send', async ({ page }) => {
  await mount(page, { connected: true, expired: true });
  await page.getByRole('button', { name: 'Feedback' }).click();
  await page.getByLabel('Your note').fill('x');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
  await expect(page.getByText('Your invitation expired').first()).toBeVisible();
});

test('offline blocks send; reviewed send is explicit and never says Received', async ({ page, context }) => {
  await mount(page, { connected: true });
  await page.getByRole('button', { name: 'Feedback' }).click();
  const dlg = page.getByRole('dialog', { name: 'Send feedback' });
  await dlg.getByLabel('Your note').fill('hello garden');
  await dlg.getByRole('button', { name: 'Review' }).click();
  await context.setOffline(true);
  await expect(dlg.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
  await expect(dlg.getByText('You are offline')).toBeVisible();
  await context.setOffline(false);
  await dlg.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(dlg.getByText('Saved locally')).toBeVisible();
  await expect(dlg).not.toContainText('Received:');
  expect((await state(page)).sends).toEqual([['hello garden', false]]);
});

test('picture capture is opt-in, previewable, removable', async ({ page }) => {
  await mount(page, { connected: true });
  await page.getByRole('button', { name: 'Feedback' }).click();
  expect((await state(page)).captures).toBe(0);
  const dlg = page.getByRole('dialog', { name: 'Send feedback' });
  await dlg.getByLabel('Include a picture of the game board').check();
  await expect(dlg.getByAltText(/Preview of the game picture/)).toBeVisible();
  expect((await state(page)).captures).toBe(1);
  await dlg.getByRole('button', { name: 'Remove picture' }).click();
  await expect(dlg.getByAltText(/Preview/)).toBeHidden();
  await dlg.getByLabel('Include a picture of the game board').check();
  await dlg.getByLabel('Your note').fill('with pic');
  await dlg.getByRole('button', { name: 'Review' }).click();
  await dlg.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(dlg.getByText('Saved locally')).toBeVisible();
  expect((await state(page)).sends).toEqual([['with pic', true]]);
});

test('dialog keys do not reach game; busy holds until the adapter settles; teardown disposes', async ({ page }) => {
  await mount(page, { connected: true });
  await page.evaluate(() => { (window as unknown as { __fb: { log: { hang: boolean } } }).__fb.log.hang = true; });
  await page.getByRole('button', { name: 'Feedback' }).click();
  const dlg = page.getByRole('dialog', { name: 'Send feedback' });
  await dlg.getByLabel('Your note').fill('r');
  await page.evaluate(() => { (window as unknown as { __k: number }).__k = 0; window.addEventListener('keydown', () => { (window as unknown as { __k: number }).__k++; }); });
  await dlg.getByRole('button', { name: 'Review' }).focus();
  await page.keyboard.press('r');
  expect(await page.evaluate(() => (window as unknown as { __k: number }).__k)).toBe(0);
  await dlg.getByRole('button', { name: 'Review' }).click();
  await dlg.getByRole('button', { name: 'Send', exact: true }).click();
  await page.waitForTimeout(600);
  await expect(dlg.getByText('Sending…')).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
  await page.evaluate(() => (window as unknown as { __fb: { panel: { destroy(): void } } }).__fb.panel.destroy());
  expect((await state(page)).disposed).toBe(1);
  await expect(page.locator('.playtest-feedback-dialog')).toHaveCount(0);
});

test('enrolled but offline-expired saves locally; later Received is shown separately', async ({ page }) => {
  await mount(page, { connected: false, expired: true, enrolled: true });
  await page.getByRole('button', { name: 'Feedback' }).click();
  const dlg = page.getByRole('dialog', { name: 'Send feedback' });
  await dlg.getByLabel('Your note').fill('late');
  await dlg.getByRole('button', { name: 'Review' }).click();
  await dlg.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(dlg.getByText('Saved locally. It is not received yet')).toBeVisible();
  await expect(dlg).not.toContainText('Received:');
  expect((await state(page)).sends).toEqual([['late', false]]);
  await page.evaluate(() => (window as unknown as { __fb: { rs: Set<() => void> } }).__fb.rs.forEach(l => l()));
  await expect(dlg.getByText('Received: a note saved earlier')).toBeVisible();
  await expect(dlg.getByText('Saved locally. It is not received yet')).toBeVisible();
});
