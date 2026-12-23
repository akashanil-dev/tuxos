import { test, expect } from '@playwright/test';
const password = 'Local-browser-42!'; // Synthetic credential for this disposable VM only.
async function typeLine(page, lab, text) {
  await lab.locator('.xterm-helper-textarea').focus();
  await page.keyboard.type(text); await page.keyboard.press('Enter');
}
async function passwordPrompt(lab) {
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText(/\[sudo\] password for tux:\s*$/);
}

async function openLab(page, fresh = false) {
  // First visits and returning guests both go straight to the desktop.
  await page.goto('/');
  if (fresh) await page.getByRole('button', { name: 'I’ll explore on my own' }).click();
  await page.getByRole('button', { name: 'Application Launcher', exact: true }).click();
  const search = page.getByLabel('Search applications');
  await search.fill('Linux Lab'); await search.press('Enter');
  return page.locator('.linux-lab');
}
async function ready(lab, timeout = 180_000) {
  await expect(lab.getByRole('button', { name: 'Install tree', exact: true })).toBeEnabled({ timeout });
  await expect(lab.getByRole('alert')).toHaveCount(0);
}
async function command(page, lab, text) {
  await typeLine(page, lab, text);
  await ready(lab);
}
test('real browser worker installs, saves, resumes, exports and protects a profile across tabs', async ({ page, context }, testInfo) => {
  // Exercise the guest flow without relying on a signed-in account or live API.
  await context.route('**/api/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  const lab = await openLab(page, true);
  // Merely starting a fresh VM should not claim there is unsaved user work.
  const unloadProtected = () => page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event); return event.defaultPrevented;
  });
  expect(await unloadProtected()).toBe(false);
  // The prepared machine opens by itself, without asking for a password.
  await ready(lab, 60_000);
  await command(page, lab, 'id -un; sudo -n id -un; date +year-%Y');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('tux');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('root');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText(`year-${new Date().getFullYear()}`);
  await lab.getByRole('button', { name: 'Install tree', exact: true }).click(); await ready(lab);
  await lab.getByRole('button', { name: 'Install nano', exact: true }).click(); await ready(lab);
  await command(page, lab, 'tree --version; echo browser-proof > /home/tux/browser.txt');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('tree v');
  expect(await unloadProtected()).toBe(true);
  await lab.getByRole('button', { name: 'Save session', exact: true }).click();
  await expect(lab.getByRole('status')).toContainText(/Saved .* on this device/, { timeout: 65_000 });
  expect(await unloadProtected()).toBe(false);
  await lab.getByRole('button', { name: 'Stop Linux' }).click();
  await lab.getByRole('button', { name: 'Resume Linux' }).click(); await ready(lab);
  await command(page, lab, 'cat /home/tux/browser.txt');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('browser-proof');
  await command(page, lab, 'sudo apt remove -y nano; test ! -e /usr/bin/nano && echo nano-removed');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('nano-removed');

  const other = await context.newPage(); const otherLab = await openLab(other);
  await expect(otherLab.getByRole('alert')).toContainText('another tab');
  await otherLab.getByText('Storage and backups', { exact: true }).click();
  await otherLab.getByRole('button', { name: 'Delete local save' }).click();
  await expect(otherLab.getByRole('alert')).toContainText('another tab');
  await other.close();

  await lab.getByText('Storage and backups', { exact: true }).click();
  const download = page.waitForEvent('download');
  await lab.getByRole('button', { name: 'Download last save' }).click();
  const backup = await download;
  expect(backup.suggestedFilename()).toMatch(/\.tuxlab$/);
  await lab.getByRole('button', { name: 'Stop Linux' }).click();
  await lab.getByRole('button', { name: 'Delete local save' }).click();
  await expect(lab.getByRole('button', { name: 'Start Linux', exact: true })).toBeEnabled();
  await lab.locator('input[type=file]').setInputFiles(await backup.path());
  await expect(lab.getByRole('status')).toContainText('Backup imported', { timeout: 30_000 });
  await lab.getByRole('button', { name: 'Resume Linux' }).click(); await ready(lab);
  await command(page, lab, 'cat /home/tux/browser.txt; dpkg -s tree');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('browser-proof');
  await command(page, lab, 'sudo id -un');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('root');
  await page.screenshot({ path: testInfo.outputPath('linux-lab.png') });
  page.removeAllListeners('dialog');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Close Linux Lab', exact: true }).click();
  await expect(lab).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Close Linux Lab', exact: true }).click();
  await expect(lab).toHaveCount(0);
  expect(errors).toEqual([]);
});
test('boots Linux and asks for a password when the prepared machine cannot be downloaded', async ({ page, context }) => {
  await context.route('**/api/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  await context.route('**/ready-*.bin', route => route.fulfill({ status: 404, body: '' }));
  const lab = await openLab(page, true);
  await expect(lab.getByRole('status')).toContainText('Set your separate Linux password', { timeout: 95_000 });
  await typeLine(page, lab, password);
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText(/Retype new password:\s*$/);
  await typeLine(page, lab, password); await ready(lab);
  await expect(lab.locator('.xterm-accessibility-tree')).not.toContainText(password);
  await typeLine(page, lab, 'sudo id -un'); await passwordPrompt(lab);
  await typeLine(page, lab, 'Wrong-browser-password!');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('Sorry, try again.');
  await passwordPrompt(lab); await typeLine(page, lab, password); await ready(lab);
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('root');
});
test('hands commands from the practice terminal to real Linux without running them', async ({ page, context }, testInfo) => {
  await context.route('**/api/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  await page.goto('/');
  await page.getByRole('button', { name: 'I’ll explore on my own' }).click();
  const search = page.getByLabel('Search applications');
  const launch = async name => { await page.getByRole('button', { name: 'Application Launcher', exact: true }).click(); await search.fill(name); await search.press('Enter'); };
  await launch('Terminal');
  const practice = page.locator('.terminal-install-window').first();
  const offer = practice.getByRole('button', { name: 'Try it in real Linux' });
  const type = async text => { await practice.locator('.xterm-helper-textarea').focus(); await page.keyboard.type(text); await page.keyboard.press('Enter'); };
  await expect(practice.locator('.xterm-rows')).toContainText('$');
  await type('ls -lS /'); await expect(offer).toBeVisible();
  await type('curl example.com'); await expect(offer).toHaveCount(0);
  await type('echo $((40+2))-$(echo real)'); await expect(offer).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('offer.png') });
  await offer.click();
  const lab = page.locator('.linux-lab'), text = lab.locator('.xterm-accessibility-tree');
  await expect(lab.getByRole('status')).toContainText('Press Enter to run it', { timeout: 60_000 });
  await expect(text).toContainText('echo $((40+2))');
  await expect(text).not.toContainText('42-real');
  await page.screenshot({ path: testInfo.outputPath('typed.png') });
  // A newer command replaces one that is still waiting for Enter.
  await page.locator('.plasma-panel').getByRole('button', { name: /explorer@tuxos|^Terminal/ }).first().click();
  await type('sed --version'); await offer.click();
  await expect(text).toContainText('sed --version');
  await expect(text).not.toContainText('40+2');
  await lab.locator('.xterm-helper-textarea').focus(); await page.keyboard.press('Enter');
  await expect(text).toContainText('GNU sed'); await ready(lab);
  // Choosing the kind of terminal.
  await page.locator('.plasma-panel').getByRole('button', { name: /explorer@tuxos|^Terminal/ }).first().click();
  await practice.getByRole('button', { name: /New terminal/ }).click();
  await page.screenshot({ path: testInfo.outputPath('menu.png') });
  await practice.getByRole('menuitem', { name: /Practice/ }).click();
  await expect(page.locator('.terminal-install-window')).toHaveCount(2);
});
