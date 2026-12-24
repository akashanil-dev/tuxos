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
  await expect(lab).toHaveAttribute('data-state', 'ready', { timeout });
  await expect(lab.getByRole('alert')).toHaveCount(0);
}
async function command(page, lab, text) {
  await typeLine(page, lab, text);
  await expect(lab).toHaveAttribute('data-state', 'ready', { timeout: 180_000 });
}
async function install(lab, name, timeout) {
  await lab.getByRole('button', { name: /^Programs/ }).click();
  await lab.getByRole('button', { name: `Install ${name}`, exact: true }).click();
  await expect(lab).toHaveAttribute('data-state', 'busy'); await ready(lab, timeout);
}
const closeWindow = async (page, lab) => { await page.getByRole('button', { name: 'Close Linux Lab', exact: true }).click(); await expect(lab).toHaveCount(0, { timeout: 3000 }); };
const reopen = async page => { const search = page.getByLabel('Search applications'); await page.getByRole('button', { name: 'Application Launcher', exact: true }).click(); await search.fill('Linux Lab'); await search.press('Enter'); };
const screen = lab => lab.locator('.xterm-accessibility-tree');

test('opens, works and closes like a terminal, and keeps the machine by itself', async ({ page, context }, testInfo) => {
  // Exercise the guest flow without relying on a signed-in account or live API.
  await context.route('**/api/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  const errors = [], dialogs = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => { dialogs.push(dialog.message()); void dialog.accept(); });
  const lab = await openLab(page, true);
  await ready(lab, 60_000);
  await page.screenshot({ path: testInfo.outputPath('opened.png') });
  await command(page, lab, 'id -un; sudo -n id -un; date +year-%Y; stty size; history');
  await expect(screen(lab)).toContainText(`year-${new Date().getFullYear()}`);
  await expect(screen(lab)).toContainText('root');
  await expect(screen(lab)).not.toContainText('HISTCONTROL');
  // Read the actual stty row. Chromium can preserve nonbreaking spaces and
  // xterm updates the accessibility rows asynchronously.
  async function terminalColumns() {
    const rows = await screen(lab).getByRole('listitem').allTextContents();
    const size = rows.map(row => row.match(/^\s*\d+\s+(\d+)\s*$/)).find(Boolean);
    return Number(size?.[1] ?? 0);
  }
  await expect.poll(terminalColumns).toBeGreaterThan(90);
  const columns = await terminalColumns();
  // Linux follows the window's size, without showing how.
  await page.getByRole('button', { name: 'Maximize Linux Lab', exact: true }).click(); await page.waitForTimeout(1500);
  await command(page, lab, 'clear; stty size');
  await expect.poll(terminalColumns).toBeGreaterThan(columns + 10);
  await install(lab, 'tree');

  // Closed right after a command, while a program runs, and inside an editor: no questions, nothing lost.
  await command(page, lab, 'echo first > one.txt');
  await closeWindow(page, lab); await reopen(page); await ready(lab, 60_000);
  await command(page, lab, 'cat one.txt; tree --version; echo second > two.txt'); await expect(screen(lab)).toContainText('first'); await expect(screen(lab)).toContainText('tree v');
  await typeLine(page, lab, 'sleep 500'); await expect(lab).toHaveAttribute('data-state', 'busy');
  await closeWindow(page, lab); await reopen(page); await ready(lab, 60_000);
  await install(lab, 'nano');
  await command(page, lab, 'cat two.txt; echo third > three.txt'); await expect(screen(lab)).toContainText('second');
  await typeLine(page, lab, 'nano one.txt'); await expect(screen(lab)).toContainText('GNU nano');
  await closeWindow(page, lab); await reopen(page); await ready(lab, 60_000);
  await command(page, lab, 'cat three.txt'); await expect(screen(lab)).toContainText('third');
  // A reload keeps what was saved in the background.
  await command(page, lab, 'echo fourth > four.txt'); await page.waitForTimeout(24_000);
  await page.reload(); await ready(lab, 60_000);
  await command(page, lab, 'cat four.txt'); await expect(screen(lab)).toContainText('fourth');

  const other = await context.newPage(); const otherLab = await openLab(other);
  await expect(otherLab.getByRole('alert')).toContainText('another tab');
  await other.close();

  // A copy, a fresh machine, and the copy again. These replace the machine, so they ask inside the window.
  const options = lab.getByRole('button', { name: 'Machine options' });
  await options.click();
  const download = page.waitForEvent('download');
  await lab.getByRole('button', { name: /Download a copy/ }).click();
  const backup = await download;
  expect(backup.suggestedFilename()).toMatch(/\.tuxlab$/);
  await options.click(); await lab.getByRole('button', { name: /Start over/ }).click();
  await lab.getByRole('alertdialog').getByRole('button', { name: 'Start over' }).click();
  await expect(lab).toHaveAttribute('data-state', 'starting'); await ready(lab, 60_000);
  await command(page, lab, 'ls; echo fresh-$?'); await expect(screen(lab)).toContainText('fresh-0'); await expect(screen(lab)).not.toContainText('one.txt');
  await options.click(); await lab.locator('input[type=file]').setInputFiles(await backup.path());
  await lab.getByRole('button', { name: 'Replace' }).click();
  await expect(lab).toHaveAttribute('data-state', 'starting'); await ready(lab, 60_000);
  await command(page, lab, 'cat four.txt'); await expect(screen(lab)).toContainText('fourth');

  // Leaving a root shell stays; leaving your own closes the window.
  await command(page, lab, 'sudo -i'); await expect(screen(lab)).toContainText('root@linux-lab');
  await command(page, lab, 'exit'); await expect(lab).toBeVisible();
  await typeLine(page, lab, 'exit'); await expect(lab).toHaveCount(0, { timeout: 10_000 });
  expect(dialogs).toEqual([]); expect(errors).toEqual([]);
});
test('keeps a machine with git installed', async ({ page, context }) => {
  await context.route('**/api/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  const lab = await openLab(page, true); await ready(lab, 60_000);
  await install(lab, 'git', 420_000);
  await closeWindow(page, lab); await reopen(page); await ready(lab, 90_000);
  await command(page, lab, 'git --version'); await expect(screen(lab)).toContainText('git version 2');
});
test('boots Linux and asks for a password when the prepared machine cannot be downloaded', async ({ page, context }) => {
  await context.route('**/api/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  await context.route('**/ready-*.bin', route => route.fulfill({ status: 404, body: '' }));
  const lab = await openLab(page, true);
  await expect(lab.getByRole('status')).toContainText('Choose a separate Linux password', { timeout: 95_000 });
  await typeLine(page, lab, password);
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText(/Retype new password:\s*$/);
  await typeLine(page, lab, password); await expect(screen(lab)).toContainText('tux@linux-lab:~$', { timeout: 60_000 }); await ready(lab);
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
