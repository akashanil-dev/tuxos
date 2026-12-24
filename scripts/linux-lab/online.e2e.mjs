// Needs the API with PACKAGE_STORE_PATH set on port 8787, and downloads from Debian:
//   npx playwright test --config scripts/linux-lab/playwright.config.mjs online.e2e.mjs
import { test, expect } from '@playwright/test';
test('two visitors install a package that is not in the image, and Debian is asked once', async ({ browser }, testInfo) => {
  test.skip(!process.env.PACKAGE_API, 'Set PACKAGE_API=1 with the package store running.');
  const served = [];
  for (const visitor of ['first', 'second']) {
    const context = await browser.newContext(), page = await context.newPage();
    page.on('response', response => { if (response.url().includes('/api/packages')) served.push([visitor, response.status(), response.headers()['x-package-store'], decodeURIComponent(response.url()).split('/').pop()]); });
    await page.goto('/');
    await page.getByRole('button', { name: 'I’ll explore on my own' }).click();
    await page.getByRole('button', { name: 'Application Launcher', exact: true }).click();
    const search = page.getByLabel('Search applications');
    await search.fill('Linux Lab'); await search.press('Enter');
    const lab = page.locator('.linux-lab'), text = lab.locator('.xterm-accessibility-tree');
    const ready = timeout => expect(lab).toHaveAttribute('data-state', 'ready', { timeout });
    const install = async name => {
      await lab.getByRole('button', { name: /^Programs/ }).click();
      await lab.getByRole('button', { name: `Install ${name}`, exact: true }).click();
      await expect(lab).toHaveAttribute('data-state', 'busy'); await ready(240_000);
    };
    await ready(90_000); await install('ninvaders');
    await lab.locator('.xterm-helper-textarea').focus();
    await page.keyboard.type('clear; test -x /usr/games/ninvaders && echo it-is-$((40+2)); curl -m 5 example.com; sudo apt install -y no-such-thing'); await page.keyboard.press('Enter');
    await expect(text).toContainText('it-is-42', { timeout: 60_000 });
    await expect(text).toContainText('Unable to locate package no-such-thing', { timeout: 60_000 });
    await page.screenshot({ path: testInfo.outputPath(`${visitor}.png`) });
    if (visitor === 'second') {
      await ready(30_000);
      await page.getByRole('button', { name: 'Close Linux Lab', exact: true }).click(); await expect(lab).toHaveCount(0);
      await page.getByRole('button', { name: 'Application Launcher', exact: true }).click(); await search.fill('Linux Lab'); await search.press('Enter');
      await ready(90_000);
      // The network has to survive being saved and restored.
      await install('sl');
      await lab.locator('.xterm-helper-textarea').focus();
      await page.keyboard.type('clear; test -x /usr/games/sl && echo after-$((40+2))'); await page.keyboard.press('Enter');
      await expect(text).toContainText('after-42', { timeout: 60_000 });
    }
    await context.close();
  }
  console.log(served);
  expect(served.length).toBeGreaterThan(2);
  expect(served.every(([, status]) => status === 200)).toBe(true);
  expect(served.filter(([visitor]) => visitor === 'second').filter(([, , , name]) => name.startsWith('ninvaders')).map(([, , hit]) => hit)).toEqual(['hit']);
});
