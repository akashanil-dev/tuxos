import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium, expect } from '@playwright/test';

const [origin, revision] = process.argv.slice(2);
assert.ok(revision && origin);
async function get(path, status = 200) {
  const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(90000) });
  assert.equal(response.status, status, path);
  return response;
}
assert.equal((await (await get('/version.txt')).text()).trim(), revision);
assert.equal((await (await get('/api/health')).json()).ok, true);
await get('/api/save', 401);
await get('/api/packages?url=invalid', 403);
const index = await get('/');
assert.equal(index.headers.get('x-frame-options'), 'DENY');
assert.equal(index.headers.get('x-content-type-options'), 'nosniff');
assert.match(index.headers.get('cache-control'), /no-cache/);
assert.equal(await index.text(), await (await get('/test-spa-route')).text());
await get('/linux-lab/objects/missing.bin', 404);
const response = await get('/linux-lab/manifest.json');
assert.match(response.headers.get('cache-control'), /no-cache/);
const manifest = await response.json();
assert.equal(manifest.network, 'packages');
for (const [name, meta] of Object.entries(manifest.assets)) {
  const asset = await get(manifest.baseUrl + name);
  assert.match(asset.headers.get('cache-control'), /immutable/);
  assert.equal(createHash('sha256').update(new Uint8Array(await asset.arrayBuffer())).digest('hex'), meta.sha256, name);
}
console.log('Release, API, SPA, cache headers and Linux assets verified', revision, manifest.id);
const browser = await chromium.launch({executablePath:process.env.TUXOS_CHROMIUM_PATH});
try {
  const page = await browser.newPage({viewport:{width:1440,height:1000}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  const click = name => page.getByRole('button', { name, exact: true }).click();
  await click('I’ll explore on my own');
  await click('Ask Vasu, your Linux tutor');
  await page.getByLabel('Ask Vasu', {exact:true}).fill('what does pwd do?');
  await click('Ask');
  await expect(page.locator('.tutor-log')).toContainText(/Print the/i);
  await click('Close tutor');
  await click('Application Launcher');
  const search = page.getByLabel('Search applications');
  await search.fill('Linux Lab');
  await search.press('Enter');
  const lab = page.locator('.linux-lab');
  await expect(lab).toHaveAttribute('data-state', 'ready', {timeout:120000});
  await lab.locator('.xterm-helper-textarea').focus();
  await page.keyboard.type('echo linux-$((6*7))');
  await page.keyboard.press('Enter');
  await expect(lab.locator('.xterm-accessibility-tree')).toContainText('linux-42', {timeout:30000});
  assert.deepEqual(errors, []);
  console.log('Guest desktop, offline Vasu and Linux command passed.');
} finally { await browser.close(); }
