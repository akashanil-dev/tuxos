import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir, stat, copyFile, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publishLinuxLab } from './publish-linux-lab.mjs';
const hash = data => createHash('sha256').update(data).digest('hex');
async function fixture(t) {
  const work = await mkdtemp(join(tmpdir(), 'tuxos-linux-publish-'));
  t.after(() => rm(work, { recursive: true, force: true }));
  const destination = join(work, 'shared');
  async function image(char) {
    const source = join(work, char), id = 'debian-12-' + char.repeat(20);
    await mkdir(join(source, id), { recursive: true }); await mkdir(join(source, 'objects'));
    const object = Buffer.from('one shared package'), name = hash(object) + '.bin';
    await writeFile(join(source, 'objects', name), object);
    const manifest = { schema: 1, id, baseUrl: `/linux-lab/${id}/`, objectsUrl: '/linux-lab/objects/', assets: {} };
    for (const name of ['fs.json', 'vmlinuz-virt', 'initramfs-virt', 'seabios.bin', 'catalog.json']) {
      const bytes = Buffer.from(name === 'fs.json' ? JSON.stringify({ fsroot: [['package', object.length, 0, 0o100644, 0, 0, hash(object) + '.bin']] }) : char);
      await writeFile(join(source, id, name), bytes); manifest.assets[name] = { bytes: bytes.length, sha256: hash(bytes) };
    }
    await writeFile(join(source, 'manifest.json'), JSON.stringify(manifest));
    return { source, id, name };
  }
  return { image, destination };
}
test('shares package bytes across immutable images and safely repeats publication', async t => {
  const { image, destination } = await fixture(t), a = await image('a'), b = await image('b');
  await publishLinuxLab(a.source, destination); await publishLinuxLab(b.source, destination);
  assert.equal((await readdir(join(destination, 'objects'))).length, 1);
  assert.equal((await publishLinuxLab(b.source, destination)).addedFiles, 0);
  await readFile(join(destination, a.id, 'fs.json'));
  assert.equal(JSON.parse(await readFile(join(destination, 'manifest.json'))).id, b.id);
});
test('quota rejection preserves the active manifest and immutable files', async t => {
  const { image, destination } = await fixture(t), a = await image('a'), b = await image('b');
  const prior = await publishLinuxLab(a.source, destination);
  await assert.rejects(publishLinuxLab(b.source, destination, prior.bytes), /budget/);
  assert.equal(JSON.parse(await readFile(join(destination, 'manifest.json'))).id, a.id);
  assert.ok(!(await readdir(destination)).includes(b.id));
});
test('deduplicates boot assets and existing copies without changing immutable contents', async t => {
  const { image, destination } = await fixture(t), a = await image('a');
  const first = await publishLinuxLab(a.source, destination);
  const kernel = join(destination, a.id, 'vmlinuz-virt');
  const initrd = join(destination, a.id, 'initramfs-virt');
  assert.equal((await stat(kernel)).ino, (await stat(initrd)).ino);
  // Simulate a retained image copied by an older publisher/build tool.
  await copyFile(initrd, initrd + '.copy'); await rename(initrd + '.copy', initrd);
  assert.notEqual((await stat(kernel)).ino, (await stat(initrd)).ino);
  const again = await publishLinuxLab(a.source, destination, first.bytes);
  assert.equal(again.bytes, first.bytes);
  assert.equal((await stat(kernel)).ino, (await stat(initrd)).ino);
  assert.equal(await readFile(kernel, 'utf8'), 'a');
  assert.equal(await readFile(initrd, 'utf8'), 'a');
});
test('rejects corrupted content without changing the active manifest', async t => {
  const { image, destination } = await fixture(t), a = await image('a'), b = await image('b');
  await publishLinuxLab(a.source, destination);
  await writeFile(join(b.source, 'objects', b.name), 'corrupted');
  await assert.rejects(publishLinuxLab(b.source, destination), /Invalid Linux object/);
  assert.equal(JSON.parse(await readFile(join(destination, 'manifest.json'))).id, a.id);
});
test('keeps only the current ready-made machine, outside the budget, and rejects a damaged one', async t => {
  const { image, destination } = await fixture(t), a = await image('a');
  const add = async text => {
    const bytes = Buffer.from(text), sha256 = hash(bytes), name = `ready-${sha256.slice(0, 20)}.bin`;
    const manifest = JSON.parse(await readFile(join(a.source, 'manifest.json')));
    if (manifest.ready) await rm(join(a.source, a.id, manifest.ready.name));
    manifest.ready = { name, bytes: bytes.length, sha256, rawBytes: 1 };
    await writeFile(join(a.source, a.id, name), bytes); await writeFile(join(a.source, 'manifest.json'), JSON.stringify(manifest));
    return name;
  };
  const machines = async () => (await readdir(join(destination, a.id))).filter(name => name.startsWith('ready-'));
  const first = await add('first machine'), { bytes } = await publishLinuxLab(a.source, destination);
  assert.deepEqual(await machines(), [first]);
  const second = await add('other machine');
  await publishLinuxLab(a.source, destination, bytes);
  assert.deepEqual(await machines(), [second]);
  await add('third machine'); const manifest = JSON.parse(await readFile(join(a.source, 'manifest.json')));
  await writeFile(join(a.source, a.id, manifest.ready.name), 'damaged');
  await assert.rejects(publishLinuxLab(a.source, destination), /ready/);
  assert.deepEqual(await machines(), [second]);
});
