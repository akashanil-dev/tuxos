import { V86 } from 'v86';
import wasmUrl from 'v86/build/v86.wasm?url';
import { fixSymlinkSizes } from './filesystem';
import { connectPackages, NETWORK_CARD, NETWORK_CMDLINE, packageStore } from './network';
import { decompressState, isTerminalReply, isShellPrompt, isPasswordSetupPrompt, terminalBytes, MAX_RAW_BYTES, MIB, validateManifest, type WorkerInput, type WorkerOutput, type LabManifest } from './protocol';

// The guest reads the immutable hosted filesystem and, in images made for it, Debian packages through our own
// server (network.ts). It cannot contact any other address. Older images and saves have no network card at all.
const send = (message: WorkerOutput, transfer: Transferable[] = []) => globalThis.postMessage(message, { transfer });
let vm: V86 | undefined, started = false, atPrompt = false, saving = false;
let pending: number[] = [], tail = '', flushTimer: ReturnType<typeof setTimeout> | undefined;
const flush = () => {
  flushTimer = undefined;
  if (pending.length) { const bytes = new Uint8Array(pending); pending = []; send({ type: 'output', bytes }, [bytes.buffer]); }
};
async function asset(manifest: LabManifest, origin: string, name: string): Promise<ArrayBuffer> {
  const response = await fetch(new URL(manifest.baseUrl + name, origin));
  if (!response.ok) throw new Error(`Linux image file ${name} is unavailable (${response.status}).`);
  const bytes = await response.arrayBuffer();
  const hash = await hashOf(bytes);
  if (bytes.byteLength !== manifest.assets[name]!.bytes || hash !== manifest.assets[name]!.sha256) throw new Error(`Linux image integrity check failed: ${name}.`);
  return bytes;
}
async function hashOf(bytes: ArrayBuffer): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('');
}
/** The already started machine, or undefined when it cannot be used and Linux has to boot instead. */
async function readyState(manifest: LabManifest, origin: string): Promise<ArrayBuffer | undefined> {
  if (!manifest.ready) return undefined;
  try {
    const { name, bytes, sha256 } = manifest.ready;
    const response = await fetch(new URL(manifest.baseUrl + name, origin));
    if (!response.ok || !response.body) return undefined;
    const data = new Uint8Array(bytes), reader = response.body.getReader();
    let loaded = 0, reported = 0;
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      if (loaded + part.value.byteLength > bytes) { await reader.cancel(); return undefined; }
      data.set(part.value, loaded); loaded += part.value.byteLength;
      if (loaded - reported > MIB / 2) { reported = loaded; send({ type: 'progress', loaded, total: bytes }); }
    }
    return loaded === bytes && await hashOf(data.buffer) === sha256 ? await decompressState(data.buffer) : undefined;
  } catch { return undefined; }
}
async function start(message: Extract<WorkerInput, { type: 'start' }>) {
  if (started) throw new Error('Linux Lab is already running.');
  started = true;
  const manifest = validateManifest(message.manifest);
  const files = Promise.all(['seabios.bin', 'fs.json'].map(name => asset(manifest, message.origin, name)));
  files.catch(() => undefined); // Awaited below, after the machine's own download.
  const ready = message.state ? undefined : await readyState(manifest, message.origin);
  const state = message.state ? await decompressState(message.state) : ready;
  let waitingForSetup = manifest.sudoAuth === 'password' && !state;
  if (!state) send({ type: 'cold' });
  // A resumed machine already has its kernel in memory.
  const [kernel, initrd] = state ? [] : await Promise.all(['vmlinuz-virt', 'initramfs-virt'].map(name => asset(manifest, message.origin, name)));
  const [bios, tree] = await files;
  const treeUrl = URL.createObjectURL(new Blob([tree!], { type: 'application/json' }));
  vm = new V86({
    wasm_path: new URL(wasmUrl, message.origin).href,
    bios: { buffer: bios! }, ...(state ? {} : { bzimage: { buffer: kernel! }, initrd: { buffer: initrd! } }),
    filesystem: { basefs: treeUrl, baseurl: new URL(manifest.objectsUrl, message.origin).href },
    memory_size: manifest.memoryMiB * MIB,
    cmdline: 'rw root=host9p rootfstype=9p rootflags=trans=virtio,version=9p2000.L console=ttyS0 init=/sbin/tuxos-init quiet' + (manifest.network ? NETWORK_CMDLINE : ''),
    ...(manifest.network ? { net_device: NETWORK_CARD } : {}),
    disable_keyboard: true, disable_mouse: true, disable_speaker: true, autostart: false,
  });
  vm.add_listener('serial0-output-byte', byte => {
    pending.push(byte);
    tail = (tail + String.fromCharCode(byte)).slice(-250);
    if (waitingForSetup && isPasswordSetupPrompt(tail)) { waitingForSetup = false; send({ type: 'password-setup' }); }
    if (isShellPrompt(tail)) { atPrompt = true; send({ type: 'prompt', value: true }); }
    if (!flushTimer) flushTimer = setTimeout(flush, 16);
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The Linux runtime took too long to initialize. Stop it and try again.')), 30_000);
    vm!.add_listener('emulator-ready', () => { clearTimeout(timer); resolve(); });
    vm!.add_listener('download-error', () => { clearTimeout(timer); reject(new Error('A shared Linux file could not be downloaded.')); });
  });
  URL.revokeObjectURL(treeUrl);
  fixSymlinkSizes(vm);
  if (manifest.network) connectPackages(vm, { catalogue: name => asset(manifest, message.origin, name), store: packageStore(message.origin) });
  if (state) { await vm.restore_state(state); atPrompt = true; }
  await vm.run();
  send({ type: 'ready' });
  if (ready) {
    // The machine was saved when the image was built, so set its clock before handing it over.
    atPrompt = false; tail = '';
    vm.serial0_send(` sudo date -s @${Math.floor(Date.now() / 1000)} >/dev/null; clear\r`);
  } else if (state) { send({ type: 'prompt', value: true }); vm.serial0_send('\r'); }
}
globalThis.onmessage = async (event: MessageEvent<WorkerInput>) => {
  const message = event.data;
  try {
    if (message.type === 'start') await start(message);
    else if (message.type === 'input') {
      if (!vm || saving) return;
      if (!isTerminalReply(message.text)) { atPrompt = false; tail = ''; send({ type: 'prompt', value: false }); }
      vm.serial0_send(terminalBytes(message.text));
    } else {
      if (!vm || saving || !atPrompt) throw new Error('Finish the current command and return to the shell prompt before saving.');
      saving = true;
      try {
        await vm.stop();
        const raw = await vm.save_state();
        if (raw.byteLength > MAX_RAW_BYTES) throw new Error('The session exceeds its memory budget. Remove unneeded files before saving.');
        const data = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
        if (data.byteLength > 64 * MIB) throw new Error('This session exceeds the 64 MiB save limit. The previous save is still safe.');
        send({ type: 'saved', request: message.request, data, rawBytes: raw.byteLength }, [data]);
      } finally { saving = false; await vm.run(); }
    }
  } catch (error) { send({ type: 'error', message: error instanceof Error ? error.message : String(error), request: message.type === 'save' ? message.request : undefined }); }
};
globalThis.addEventListener('unhandledrejection', event => { event.preventDefault(); send({ type: 'error', message: 'Linux runtime failed: ' + String(event.reason) }); });
