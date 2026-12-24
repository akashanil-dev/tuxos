import { fixSymlinkSizes } from '../../apps/web/src/linux-lab/filesystem.ts';
import { terminalBytes } from '../../apps/web/src/linux-lab/protocol.ts';
import { connectPackages, NETWORK_CARD, NETWORK_CMDLINE } from '../../apps/web/src/linux-lab/network.ts';
import { LAB_COMMANDS, LAB_PACKAGES } from '../../modules/terminal/src/real-linux.ts';
import { V86 } from 'v86';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { stripVTControlCharacters } from 'node:util';

const root = fileURLToPath(new URL('../../', import.meta.url));
const publicDir = resolve(root, 'apps/web/public');
const manifest = JSON.parse(await readFile(resolve(publicDir, 'linux-lab/manifest.json'), 'utf8'));
const base = resolve(publicDir, manifest.baseUrl.slice(1));
let vm, output = '';
const INITIAL_PASSWORD = 'Local-test-é-42!';
let password = INITIAL_PASSWORD, setupCount = 0;
const send = text => vm.serial0_send(terminalBytes(text));
const options = {
  wasm_path: resolve(root, 'node_modules/v86/build/v86.wasm'),
  bios: { url: resolve(base, 'seabios.bin') },
  bzimage: { url: resolve(base, 'vmlinuz-virt') },
  initrd: { url: resolve(base, 'initramfs-virt') },
  filesystem: { basefs: resolve(base, 'fs.json'), baseurl: resolve(publicDir, manifest.objectsUrl.slice(1)) + '/' },
  memory_size: manifest.memoryMiB * 1024 * 1024,
  cmdline: 'rw root=host9p rootfstype=9p rootflags=trans=virtio,version=9p2000.L console=ttyS0 init=/sbin/tuxos-init quiet' + (manifest.network ? NETWORK_CMDLINE : ''),
  ...(manifest.network ? { net_device: NETWORK_CARD } : {}),
  disable_keyboard: true, disable_mouse: true, disable_speaker: true,
  autostart: false,
};
async function waitFor(pattern, timeout = 90_000, tick = () => {}) {
  const start = Date.now();
  let nextProgress = start + 30_000;
  while (!pattern.test(output)) {
    tick();
    if (Date.now() - start > timeout) throw new Error(`Timeout waiting for ${pattern}\n${output.slice(-7000)}`);
    if (Date.now() >= nextProgress) {
      console.log('Linux progress:', stripVTControlCharacters(output.slice(-300)));
      nextProgress = Date.now() + 30_000;
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}
async function create(state) {
  output = '';
  vm = new V86(options);
  vm.add_listener('serial0-output-byte', byte => { output += String.fromCharCode(byte); });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Emulator initialization timed out')), 30_000);
    vm.add_listener('emulator-ready', () => { clearTimeout(timeout); resolve(); });
  });
  fixSymlinkSizes(vm);
  // Everything here must work with the package store down. PACKAGE_API adds a real download at the end.
  if (manifest.network) connectPackages(vm, {
    catalogue: async name => { const data = await readFile(resolve(base, name)); return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength); },
    store: address => process.env.PACKAGE_API ? fetch(`${process.env.PACKAGE_API}/api/packages?url=${encodeURIComponent(address)}`) : Promise.reject(new Error('offline')),
  });
  if (state) await vm.restore_state(state);
  await vm.run();
  if (!state) {
    password = INITIAL_PASSWORD;
    await waitFor(/New password: $/);
    if (setupCount++ === 0) {
      send('Mismatch-first-42!\n'); await waitFor(/Retype new password: $/);
      send('Mismatch-second-42!\n');
      await waitFor(/Password setup was not completed[\s\S]*New password: $/);
      assert.ok(!output.includes('Mismatch-first-42!') && !output.includes('Mismatch-second-42!'));
    }
    send(password + '\n'); await waitFor(/Retype new password: $/);
    send(password + '\n'); await waitFor(/tux@linux-lab:.*\$ /);
    assert.ok(!output.includes(terminalBytes(password)));
  }
}
async function command(text, timeout = 90_000, answers = [password]) {
  output = '';
  send(text + '; printf "\\n__TUXOS_RC__%s\\n" "$?"\n');
  let offset = 0, answered = 0;
  await waitFor(/\n__TUXOS_RC__\d+\r?\n/, timeout, () => {
    if (output.slice(offset).includes('[sudo] password for tux: ')) {
      assert.ok(answered < answers.length, 'Unexpected extra password prompt');
      offset = output.length; send(answers[answered++] + '\n');
    }
  });
  for (const secret of answers) assert.ok(!output.includes(terminalBytes(secret)), 'Password was echoed');
  const code = Number(output.match(/\n__TUXOS_RC__(\d+)\r?\n/)[1]);
  const plain = stripVTControlCharacters(output).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  console.log(text, '=>', code, plain.slice(-1200));
  return { code, output: plain };
}
try {
  const bootStarted = Date.now();
  await create();
  console.log('Cold boot milliseconds:', Date.now() - bootStarted);
  assert.match((await command('uname -m')).output, /i[3-6]86/);
  assert.match((await command('id -u')).output, /\n1000\n/);
  assert.match((await command('whoami')).output, /\ntux\n/);
  assert.match((await command('pwd')).output, /\n\/home\/tux\n/);
  assert.notEqual((await command('touch /root/permission-proof')).code, 0);
  assert.notEqual((await command('apt install -y tree')).code, 0);
  assert.notEqual((await command('sudo -n id -u')).code, 0);
  assert.notEqual((await command('sudo id -u', 90_000, Array(3).fill('Incorrect-password-42!'))).code, 0);
  assert.match((await command('sudo id -u')).output, /\n0\n/);
  assert.match((await command('sudo -n id -u')).output, /\n0\n/);
  assert.notEqual((await command('sudo -k; sudo -n id -u')).code, 0);
  assert.match((await command('sudo id -u')).output, /\n0\n/);
  assert.notEqual((await command('sudo -u nobody sudo -n id')).code, 0);
  output = ''; vm.serial0_send('sudo -i\n');
  await waitFor(/root@linux-lab:.*# /);
  assert.match((await command('id -u')).output, /\n0\n/);
  output = ''; vm.serial0_send('exit\n');
  await waitFor(/tux@linux-lab:.*\$ /);
  assert.equal((await command('sudo apt update && sudo apt install -y nano tree jq cmatrix', 180_000)).code, 0);
  assert.match((await command('nano --version')).output, /GNU nano/);
  assert.match((await command('tree --version')).output, /tree v/);
  assert.match((await command('cmatrix -V')).output, /CMatrix/);
  assert.match((await command('echo \'{"real":true}\' | jq -M .real')).output, /\r?\ntrue\r?\n/);
  assert.equal((await command('echo persistent > /home/tux/proof.txt')).code, 0);
  output = ''; send('passwd\n'); await waitFor(/Current password: $/);
  send(password + '\n'); await waitFor(/New password: $/);
  const replacement = 'Mango.river.73!';
  send(replacement + '\n'); await waitFor(/Retype new password: $/);
  send(replacement + '\n'); await waitFor(/tux@linux-lab:.*\$ /);
  assert.match(output, /password updated successfully/);
  assert.ok(!output.includes(terminalBytes(password)) && !output.includes(replacement));
  const oldPassword = password; password = replacement;
  await command('sudo -k');
  assert.notEqual((await command('sudo id -u', 90_000, Array(3).fill(oldPassword))).code, 0);
  assert.match((await command('sudo id -u')).output, /\n0\n/);
  await command('sudo -k');
  await command('sync');
  await vm.stop();
  const state = await vm.save_state();
  const compressed = gzipSync(new Uint8Array(state));
  console.log('Saved bytes:', compressed.length, 'raw:', state.byteLength);
  assert.ok(compressed.length <= manifest.maxSaveMiB * 1024 * 1024);
  assert.ok(state.byteLength <= 256 * 1024 * 1024);
  await vm.destroy();
  const restored = gunzipSync(compressed);
  await create(restored.buffer.slice(restored.byteOffset, restored.byteOffset + restored.byteLength));
  assert.match((await command('cat /home/tux/proof.txt')).output, /\r?\npersistent\r?\n/);
  assert.match((await command('id -u')).output, /\n1000\n/);
  assert.notEqual((await command('sudo -n id -u')).code, 0);
  assert.match((await command('sudo id -u')).output, /\n0\n/);
  assert.equal((await command('dpkg -s nano')).code, 0);
  assert.equal((await command('sudo apt remove -y nano')).code, 0);
  assert.match((await command('dpkg -s nano')).output, /not-installed|deinstall ok config-files|not installed/);
  assert.equal((await command('test ! -e /usr/bin/nano')).code, 0);
  if (!process.argv.includes('--core')) {
    assert.equal((await command('sudo apt install -y bash git python3 cowsay lolcat neofetch', 1_800_000)).code, 0);
    assert.match((await command('python3 -c "print(6 * 7)"')).output, /\r?\n42\r?\n/);
    assert.match((await command('git --version')).output, /git version/);
    assert.equal((await command('bash -c "test 2 -eq 2"')).code, 0);
    const cow = await command('cowsay apt');
    assert.equal(cow.code, 0);
    assert.match(cow.output, /< apt >/);
    assert.equal((await command('printf rainbow | lolcat -f')).code, 0);
    assert.match((await command('neofetch --stdout')).output, /Debian/);
  }

  if (manifest.ready) {
    await vm.destroy();
    const ready = gunzipSync(await readFile(resolve(base, manifest.ready.name)));
    const resumed = Date.now();
    await create(ready.buffer.slice(ready.byteOffset, ready.byteOffset + ready.byteLength));
    send('\r'); await waitFor(/tux@linux-lab:.*\$ $/);
    console.log('Ready machine milliseconds:', Date.now() - resumed);
    assert.match((await command('id -u')).output, /\n1000\n/);
    assert.match((await command('sudo -n id -u')).output, /\n0\n/);
    assert.notEqual((await command('test -f /home/tux/proof.txt')).code, 0);
    // The practice terminal sends people here for these commands, so each one has to exist.
    const absent = (await command(`for c in ${LAB_COMMANDS.map(name => `'${name}'`).join(' ')}; do type -t "$c" >/dev/null || echo "absent:$c"; done`)).output;
    assert.deepEqual([...absent.matchAll(/^absent:(\S+)$/gm)].map(match => match[1]), []);
    assert.equal((await command(`apt-cache show ${LAB_PACKAGES.join(' ')} >/dev/null`)).code, 0);
    assert.match((await command('neofetch --stdout')).output, /Debian/);
    assert.equal((await command('sudo apt install -y tree', 180_000)).code, 0);
    assert.match((await command('tree --version')).output, /tree v/);
    if (manifest.network) {
      if (process.env.PACKAGE_API) {
        assert.equal((await command('sudo apt install -y sl', 180_000)).code, 0);
        assert.equal((await command('test -x /usr/games/sl')).code, 0);
      } else {
        const refused = await command('sudo apt install -y sl', 180_000);
        assert.notEqual(refused.code, 0);
        assert.match(refused.output, /could not be reached/);
      }
      assert.equal((await command('sudo apt update', 180_000)).code, 0);
    }
  }

  await vm.destroy();
  await create();
  assert.notEqual((await command('dpkg -s tree')).code, 0);
  assert.notEqual((await command('test -f /home/tux/proof.txt')).code, 0);
  assert.match((await command('id -u')).output, /\n1000\n/);
  console.log('PASS: real sudo and permission boundaries, install/run/remove, compressed restore, and fresh-user isolation.');
} finally { await vm?.destroy(); }
