import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, cp, rm, rename, mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareReadyState } from './prepare.mjs';
import { publishLinuxLab } from '../../deploy/publish-linux-lab.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const destination = resolve(root, 'apps/web/public/linux-lab');
const temp = await mkdtemp(resolve(tmpdir(), 'tuxos-linux-lab-'));
let container;
try {
  execFileSync('docker', ['build', '--platform', 'linux/386', '-t', 'tuxos-linux-lab:local', resolve(root, 'scripts/linux-lab')], { stdio: 'inherit' });
  container = execFileSync('docker', ['create', 'tuxos-linux-lab:local'], { encoding: 'utf8' }).trim();
  execFileSync('docker', ['export', '-o', resolve(temp, 'root.tar'), container], { stdio: 'inherit' });
  const bundle = resolve(temp, 'bundle');
  execFileSync('python3', [resolve(root, 'scripts/linux-lab/pack.py'), resolve(temp, 'root.tar'), bundle], { stdio: 'inherit' });
  const runtime = JSON.parse(await readFile(resolve(root, 'node_modules/v86/package.json'), 'utf8')).version;
  // Direct Linux boot does not need a VGA BIOS, but the emulator needs SeaBIOS.
  const bios = await fetch('https://raw.githubusercontent.com/copy/v86/3d290f2/bios/seabios.bin');
  if (!bios.ok) throw new Error(`SeaBIOS download failed: ${bios.status}`);
  const biosBytes = new Uint8Array(await bios.arrayBuffer());
  if (createHash('sha256').update(biosBytes).digest('hex') !== '73e3f359102e3a9982c35fce98eb7cd08f18303ac7f1ba6ebfbe6cdc1c244d98') throw new Error('SeaBIOS integrity check failed.');
  await writeFile(resolve(bundle, 'seabios.bin'), biosBytes);
  await cp(resolve(root, 'node_modules/v86/LICENSE'), resolve(bundle, 'V86-LICENSE'));
  await cp(resolve(root, 'scripts/linux-lab/THIRD-PARTY.txt'), resolve(bundle, 'THIRD-PARTY.txt'));
  const identity = createHash('sha256').update(runtime);
  for (const name of (await readdir(bundle)).filter(name => name !== 'objects').sort()) identity.update(name + '\0').update(await readFile(resolve(bundle, name)));
  const id = 'debian-12-' + identity.digest('hex').slice(0, 20);
  const manifest = { schema: 1, id, runtime, loginUser: 'tux', sudoAuth: 'password', memoryMiB: 128, maxSaveMiB: 64, baseUrl: `/linux-lab/${id}/`, objectsUrl: '/linux-lab/objects/', assets: {} };
  for (const name of ['fs.json', 'vmlinuz-virt', 'initramfs-virt', 'seabios.bin', 'catalog.json']) {
    const bytes = await readFile(resolve(bundle, name));
    manifest.assets[name] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }
  const publication = resolve(temp, 'publication');
  await mkdir(publication);
  await rename(resolve(bundle, 'objects'), resolve(publication, 'objects'));
  await rename(bundle, resolve(publication, id));
  await writeFile(resolve(publication, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  await prepareReadyState(publication);
  console.log(await publishLinuxLab(publication, destination));
  console.log(`Linux Lab built: ${id}`);
} finally {
  if (container) execFileSync('docker', ['rm', container], { stdio: 'ignore' });
  await rm(temp, { recursive: true, force: true });
}
