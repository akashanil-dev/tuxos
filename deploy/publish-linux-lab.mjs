// Merge immutable image files into one bounded store. Used by local builds and deployment.
import { createHash } from 'node:crypto';
import { copyFile, link, lstat, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function files(directory, prefix = '') {
  const found = [];
  for (const item of await readdir(join(directory, prefix), { withFileTypes: true })) {
    const name = join(prefix, item.name);
    if (item.isSymbolicLink() || (!item.isDirectory() && !item.isFile())) throw new Error(`Unexpected file type: ${name}`);
    if (item.isDirectory()) found.push(...await files(directory, name));
    else found.push({ name, bytes: (await lstat(join(directory, name))).size });
  }
  return found;
}
export async function publishLinuxLab(source, destination, limitBytes = 256 * 1024 * 1024) {
  await mkdir(destination, { recursive: true });
  const lock = join(destination, '.publish-lock');
  await mkdir(lock); // Fail rather than racing another publisher's quota check.
  try {
    const manifestBytes = await readFile(join(source, 'manifest.json'));
    const manifest = JSON.parse(manifestBytes);
    if (manifest.schema !== 1 || (manifest.loginUser !== undefined && manifest.loginUser !== 'tux') || (manifest.sudoAuth !== undefined && (manifest.sudoAuth !== 'password' || manifest.loginUser !== 'tux')) || !/^(?:debian-12|alpine-3\.22)-[a-f0-9]{20}$/.test(manifest.id) || manifest.baseUrl !== `/linux-lab/${manifest.id}/` || manifest.objectsUrl !== '/linux-lab/objects/') throw new Error('Invalid Linux image manifest.');
    const incoming = await files(source);
    const digests = new Map();
    for (const { name } of incoming) {
      if (name === 'manifest.json') continue;
      const data = await readFile(join(source, name));
      digests.set(name, hash(data));
      if (name.startsWith('objects/')) {
        if (name !== `objects/${hash(data)}.bin`) throw new Error(`Invalid Linux object: ${name}`);
      } else if (!name.startsWith(`${manifest.id}/`) || name.slice(manifest.id.length + 1).includes('/')) throw new Error(`Unexpected Linux asset: ${name}`);
    }
    if (manifest.network !== undefined && manifest.network !== 'packages') throw new Error('Invalid Linux image manifest.');
    for (const name of ['fs.json', 'vmlinuz-virt', 'initramfs-virt', 'seabios.bin', 'catalog.json', ...(manifest.network ? ['apt-InRelease', 'apt-Packages.gz'] : [])]) {
      const bytes = await readFile(join(source, manifest.id, name));
      if (manifest.assets?.[name]?.sha256 !== hash(bytes) || manifest.assets[name].bytes !== bytes.length) throw new Error(`Invalid Linux asset: ${name}`);
    }
    if (manifest.ready !== undefined) {
      const { name, bytes, sha256 } = manifest.ready;
      if (!/^ready-[a-f0-9]{20}\.bin$/.test(name) || digests.get(`${manifest.id}/${name}`) !== sha256 || !sha256.startsWith(name.slice(6, 26)) || !(bytes > 0 && bytes <= 64 * 1024 * 1024) || incoming.find(item => item.name === `${manifest.id}/${name}`).bytes !== bytes) throw new Error('Invalid ready Linux machine.');
    }
    // Every regular file in the filesystem must have its immutable backing object.
    const objectNames = new Set(incoming.map(item => item.name));
    function checkTree(nodes) {
      for (const node of nodes) {
        if ((node[3] & 0o170000) === 0o040000) checkTree(node[6]);
        else if ((node[3] & 0o170000) === 0o100000 && !objectNames.has(`objects/${node[6]}`)) throw new Error(`Missing Linux object: ${node[6]}`);
      }
    }
    checkTree(JSON.parse(await readFile(join(source, manifest.id, 'fs.json'))).fsroot);
    // Saves never refer to a ready-made machine, so only the newest one is kept. Old ones go after the switch.
    const everything = await files(destination);
    const outdated = everything.filter(item => /\/ready-[a-f0-9]{20}\.bin$/.test(item.name) && item.name !== `${manifest.id}/${manifest.ready?.name}`);
    const current = everything.filter(item => !outdated.includes(item));
    const existing = new Map(current.map(item => [item.name, item.bytes]));
    // Boot assets also occur in the object store and across image versions.
    // Keep their URLs immutable while sharing identical bytes with hard links.
    const canonical = new Map(), duplicates = [];
    let total = manifestBytes.length;
    for (const item of current) {
      if (item.name === 'manifest.json') continue;
      const path = join(destination, item.name), digest = hash(await readFile(path));
      if (canonical.has(digest)) duplicates.push({ path, original: canonical.get(digest) });
      else { canonical.set(digest, path); total += item.bytes; }
    }
    const counted = new Set(canonical.keys());
    const fresh = [];
    for (const item of incoming) {
      if (item.name === 'manifest.json') continue;
      if (existing.has(item.name)) {
        if (!(await readFile(join(source, item.name))).equals(await readFile(join(destination, item.name)))) throw new Error(`Refusing to change immutable Linux file: ${item.name}`);
      } else {
        const digest = digests.get(item.name);
        if (!counted.has(digest)) { counted.add(digest); total += item.bytes; }
        fresh.push(item);
      }
    }
    if (total > limitBytes) throw new Error('Shared Linux store would exceed its 256 MiB budget. Review retained images before publishing.');
    for (const { path, original } of duplicates) {
      const [a, b] = await Promise.all([lstat(path), lstat(original)]);
      if (a.dev === b.dev && a.ino === b.ino) continue;
      const temporary = join(lock, 'file');
      await link(original, temporary);
      await rename(temporary, path);
    }
    // Readers only discover a new image after the final atomic manifest switch.
    for (const item of fresh) {
      const target = join(destination, item.name);
      await mkdir(resolve(target, '..'), { recursive: true });
      const temporary = join(lock, 'file');
      const digest = digests.get(item.name), original = canonical.get(digest);
      if (original) await link(original, temporary);
      else await copyFile(join(source, item.name), temporary);
      await rename(temporary, target);
      if (!original) canonical.set(digest, target);
    }
    await writeFile(join(lock, 'manifest.json'), manifestBytes);
    await rename(join(lock, 'manifest.json'), join(destination, 'manifest.json'));
    for (const item of outdated) await rm(join(destination, item.name), { force: true });
    return { bytes: total, addedFiles: fresh.length };
  } finally { await rm(lock, { recursive: true, force: true }); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , source, destination] = process.argv;
  if (!source || !destination) throw new Error('Usage: publish-linux-lab.mjs <bundle> <shared-store>');
  console.log(await publishLinuxLab(resolve(source), resolve(destination)));
}
