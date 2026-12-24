// Boots the published image once and stores the running machine, so visitors resume it instead of booting.
// The prepared machine has no secrets: tux has no password and may use sudo freely, because this disposable
// VM can only reach Debian packages and its files live only in the visitor's browser.
import { fixSymlinkSizes } from '../../apps/web/src/linux-lab/filesystem.ts';
import { terminalBytes } from '../../apps/web/src/linux-lab/protocol.ts';
import { connectPackages, NETWORK_CARD, NETWORK_CMDLINE } from '../../apps/web/src/linux-lab/network.ts';
import { V86 } from 'v86';
import { createHash, randomBytes } from 'node:crypto';
import { readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('../../', import.meta.url));

export async function prepareReadyState(publicationDir) {
  const manifestPath = resolve(publicationDir, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const base = resolve(publicationDir, manifest.id);
  let output = '';
  const vm = new V86({
    wasm_path: resolve(root, 'node_modules/v86/build/v86.wasm'),
    bios: { url: resolve(base, 'seabios.bin') }, bzimage: { url: resolve(base, 'vmlinuz-virt') }, initrd: { url: resolve(base, 'initramfs-virt') },
    filesystem: { basefs: resolve(base, 'fs.json'), baseurl: resolve(publicationDir, 'objects') + '/' },
    memory_size: manifest.memoryMiB * 1024 * 1024,
    cmdline: 'rw root=host9p rootfstype=9p rootflags=trans=virtio,version=9p2000.L console=ttyS0 init=/sbin/tuxos-init quiet' + (manifest.network ? NETWORK_CMDLINE : ''),
    ...(manifest.network ? { net_device: NETWORK_CARD } : {}),
    disable_keyboard: true, disable_mouse: true, disable_speaker: true, autostart: false,
  });
  const send = text => vm.serial0_send(terminalBytes(text));
  const waitFor = async (pattern, timeout = 180_000) => {
    const started = Date.now();
    while (!pattern.test(output)) {
      if (Date.now() - started > timeout) throw new Error(`Preparing Linux timed out waiting for ${pattern}\n${output.slice(-2000)}`);
      await new Promise(done => setTimeout(done, 25));
    }
  };
  const run = async (text, prompt = /tux@linux-lab:.*\$ $/) => { output = ''; send(text + '\n'); await waitFor(prompt); return output; };
  try {
    vm.add_listener('serial0-output-byte', byte => { output += String.fromCharCode(byte); });
    await new Promise((done, fail) => {
      const timer = setTimeout(() => fail(new Error('Emulator initialization timed out')), 30_000);
      vm.add_listener('emulator-ready', () => { clearTimeout(timer); done(); });
    });
    fixSymlinkSizes(vm);
    // Only the catalogue is needed here: neofetch and cmatrix come from the image itself.
    if (manifest.network) connectPackages(vm, {
      catalogue: async name => { const data = await readFile(resolve(base, name)); return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength); },
      store: async () => new Response('', { status: 503 }),
    });
    await vm.run();
    // The image insists on a password at first boot. Use a throwaway one, then remove it.
    const throwaway = randomBytes(18).toString('base64url');
    await waitFor(/New password: $/); send(throwaway + '\n');
    await waitFor(/Retype new password: $/); send(throwaway + '\n');
    await waitFor(/tux@linux-lab:.*\$ $/);
    output = ''; send('sudo -i\n'); await waitFor(/password for tux: $/); send(throwaway + '\n');
    const asRoot = /root@linux-lab:.*# $/;
    await waitFor(asRoot);
    await run("printf 'tux ALL=(ALL:ALL) NOPASSWD: ALL\\n' > /etc/sudoers.d/90-tuxos && visudo -cf /etc/sudoers && passwd -d tux", asRoot);
    // The guest disk lives in browser memory, so syncing every package file only costs time.
    await run("printf 'force-unsafe-io\\n' > /etc/dpkg/dpkg.cfg.d/91tuxos-fast; printf 'Dpkg::Progress-Fancy \"false\";\\nquiet::NoProgress \"true\";\\n' > /etc/apt/apt.conf.d/91tuxos-fast", asRoot);
    // Two small programs, so there is something to enjoy before installing anything.
    // Read the online catalogue now, so visitors can install from it without waiting for apt update first.
    if (manifest.network) { output = ''; send('date -s @' + Math.floor(Date.now() / 1000) + '; apt-get update -o APT::Update::Error-Mode=any && apt-cache show sl htop >/dev/null; echo updated-$?\n'); await waitFor(/updated-\d+[\s\S]*# $/, 400_000);
      if (!output.includes('updated-0')) throw new Error('The online catalogue does not work:\n' + output); }
    output = ''; send('apt-get install -y neofetch cmatrix; echo installed-$?\n'); await waitFor(/installed-0[\s\S]*# $/, 400_000);
    // Empty caches and blank the freed memory: the snapshot then compresses to a fraction of the size.
    // Leave 14 MiB free while blanking, or the guest runs out of memory.
    await run('rm -f /root/.bash_history /var/cache/apt/pkgcache.bin; sync; echo 3 > /proc/sys/vm/drop_caches; mkdir -p /run/blank; mount -t tmpfs -o size=100m tmpfs /run/blank; dd if=/dev/zero of=/run/blank/zero bs=1M count=$(( $(awk "/MemAvailable/ {print \\$2}" /proc/meminfo) / 1024 - 14 )); umount /run/blank; rmdir /run/blank; sync', asRoot);
    await run('exit');
    const check = await run('sudo -n sh -c \'echo ready-$(id -u)\'');
    if (!check.includes('ready-0')) throw new Error('Prepared machine does not allow sudo.');
    // neofetch looks for graphics cards, themes and a desktop by default. None exist here, and the search doubles its time.
    await run(`mkdir -p ~/.config/neofetch; printf '%s\\n' 'print_info() { info title; info underline; info "OS" distro; info "Kernel" kernel; info "Uptime" uptime; info "Packages" packages; info "Shell" shell; info "CPU" cpu; info "Memory" memory; info cols; }' > ~/.config/neofetch/config.conf`);
    const card = await run('neofetch --stdout');
    if (!card.includes('Debian')) throw new Error('neofetch does not work on the prepared machine.');
    await run('history -c; sync; clear');
    await vm.stop();
    const raw = new Uint8Array(await vm.save_state());
    const data = gzipSync(raw, { level: 9 });
    if (data.length > manifest.maxSaveMiB * 1024 * 1024) throw new Error('Prepared machine exceeds the save limit.');
    const sha256 = createHash('sha256').update(data).digest('hex');
    const name = `ready-${sha256.slice(0, 20)}.bin`;
    for (const old of await readdir(base)) if (/^ready-.*\.bin$/.test(old) && old !== name) await rm(resolve(base, old));
    await writeFile(resolve(base, name), data);
    manifest.ready = { name, bytes: data.length, sha256, rawBytes: raw.length };
    await writeFile(manifestPath + '.next', JSON.stringify(manifest, null, 2) + '\n');
    await rename(manifestPath + '.next', manifestPath);
    console.log(`Prepared Linux Lab: ${(data.length / 1048576).toFixed(1)} MiB compressed, ${(raw.length / 1048576).toFixed(1)} MiB in memory`);
    return manifest.ready;
  } finally { await vm.destroy(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await prepareReadyState(resolve(process.argv[2] ?? resolve(root, 'apps/web/public/linux-lab')));
}
