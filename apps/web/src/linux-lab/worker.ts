import { V86 } from 'v86';
import wasmUrl from 'v86/build/v86.wasm?url';
import { fixSymlinkSizes } from './filesystem';
import { connectPackages, NETWORK_CARD, NETWORK_CMDLINE, packageStore } from './network';
import { decompressState, isTerminalReply, isShellPrompt, isPasswordSetupPrompt, promptUser, terminalBytes, MAX_RAW_BYTES, MAX_SAVE_BYTES, MIB, validateManifest, type WorkerInput, type WorkerOutput, type LabManifest, type TerminalSize } from './protocol';
import { writeSave } from './storage';

// The guest reads the immutable hosted filesystem and, in images made for it, Debian packages through our own
// server (network.ts). It cannot contact any other address. Older images and saves have no network card at all.
const send = (message: WorkerOutput, transfer: Transferable[] = []) => globalThis.postMessage(message, { transfer });
let vm: V86 | undefined, started = false, atPrompt = false, saving = false;
let pending: number[] = [], tail = '', shellUser: string | undefined, flushTimer: ReturnType<typeof setTimeout> | undefined;
/** The size the window wants, and the one Linux has been told. */
let wanted: TerminalSize = { cols: 80, rows: 24 }, applied = wanted;
/** Our own housekeeping commands run unseen: their output is kept here, and typing waits until they are done. */
let hidden: { bytes: number[]; done(bytes: number[]): void } | undefined;
let held: string[] = [];
const waiting = new Set<() => void>();
const flush = () => {
  clearTimeout(flushTimer); flushTimer = undefined;
  if (pending.length) { const bytes = new Uint8Array(pending); pending = []; send({ type: 'output', bytes }, [bytes.buffer]); }
};
const type = (text: string) => { atPrompt = false; tail = ''; vm!.serial0_send(terminalBytes(text)); };
function input(text: string) {
  if (hidden || saving) { held.push(text); return; }
  if (isTerminalReply(text)) { vm!.serial0_send(text); return; }
  send({ type: 'prompt', value: false }); type(text);
}
function release() { const texts = held; held = []; texts.forEach(input); }
/** Runs a command at the prompt without showing it. Resolves with its output, which ends with the next prompt. */
function runHidden(command: string): Promise<number[]> {
  return new Promise(done => { hidden = { bytes: [], done }; type(` ${command}\r`); });
}
/** Keeps our commands out of the visitor's history, also in the shell that reads the first one. */
const QUIETLY = '[ "$HISTCONTROL" ] || { HISTCONTROL=ignoreboth; history -d -1; } 2>/dev/null; ';
async function fitTerminal() {
  if (!atPrompt || hidden || saving || (wanted.cols === applied.cols && wanted.rows === applied.rows)) return;
  const size = applied = wanted;
  await runHidden(`${QUIETLY}stty cols ${size.cols} rows ${size.rows}`);
  send({ type: 'resized', ...size });
  release();
  void fitTerminal();
}
function received(byte: number) {
  tail = (tail + String.fromCharCode(byte)).slice(-250);
  const prompt = isShellPrompt(tail);
  if (hidden) {
    hidden.bytes.push(byte);
    if (prompt) { const { bytes, done } = hidden; hidden = undefined; atPrompt = true; done(bytes); for (const resume of waiting) resume(); }
    return;
  }
  pending.push(byte);
  if (!flushTimer) flushTimer = setTimeout(flush, 16);
  // Leaving a root shell also says “logout”; only leaving the visitor's own ends the session.
  if (shellUser === 'tux' && /[\r\n]logout\r\n$/.test(tail)) { shellUser = undefined; flush(); send({ type: 'logout' }); }
  if (!prompt) return;
  atPrompt = true; shellUser = promptUser(tail);
  flush(); send({ type: 'prompt', value: true });
  for (const resume of waiting) resume();
  void fitTerminal();
}
function promptWithin(milliseconds: number): Promise<boolean> {
  if (atPrompt && !hidden) return Promise.resolve(true);
  return new Promise(resolve => {
    const finish = () => { clearTimeout(timer); waiting.delete(finish); resolve(atPrompt); };
    const timer = setTimeout(finish, milliseconds);
    waiting.add(finish);
  });
}
/** Ends whatever is running: Ctrl+C, or for programs that ignore it, such as vim and nano, suspending and ending them. */
async function endProgram(): Promise<boolean> {
  if (await promptWithin(1500)) return true;
  for (const keys of ['\x03', '\x1a', '\x14\x1a']) {
    vm!.serial0_send(keys);
    if (!await promptWithin(3000)) continue;
    await runHidden(`${QUIETLY}kill -9 $(jobs -p) 2>/dev/null; wait 2>/dev/null`);
    return true;
  }
  return false;
}
async function save(message: Extract<WorkerInput, { type: 'save' }>) {
  if (!vm || saving) throw new Error('The machine is still busy saving.');
  if (message.closing ? !await endProgram() : !atPrompt || hidden) throw new Error('A program was still running, so your latest changes were not kept.');
  saving = true;
  let raw: ArrayBuffer;
  // Linux stands still only while its memory is copied, for a fraction of a second. Then it carries on.
  try { await vm.stop(); raw = await vm.save_state(); } finally { saving = false; if (!message.closing) { await vm.run(); release(); } }
  if (raw.byteLength > MAX_RAW_BYTES) throw new Error(TOO_BIG);
  const data = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  if (data.byteLength > MAX_SAVE_BYTES) throw new Error(TOO_BIG);
  await writeSave({ user: message.user, manifest: message.manifest, data, savedAt: Date.now(), rawBytes: raw.byteLength });
  send({ type: 'saved', request: message.request, bytes: data.byteLength });
}
const TOO_BIG = 'Your Linux machine has grown too big to keep. Remove programs you do not need, or your latest changes will be lost when you close it.';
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
    received(byte);
    if (waitingForSetup && isPasswordSetupPrompt(tail)) { waitingForSetup = false; flush(); send({ type: 'password-setup' }); }
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The Linux runtime took too long to initialize. Stop it and try again.')), 30_000);
    vm!.add_listener('emulator-ready', () => { clearTimeout(timer); resolve(); });
    vm!.add_listener('download-error', () => { clearTimeout(timer); reject(new Error('A shared Linux file could not be downloaded.')); });
  });
  URL.revokeObjectURL(treeUrl);
  fixSymlinkSizes(vm);
  if (manifest.network) connectPackages(vm, { catalogue: name => asset(manifest, message.origin, name), store: packageStore(message.origin) });
  if (state) await vm.restore_state(state);
  await vm.run();
  send({ type: 'ready' });
  if (!state) return;
  // The machine was saved earlier, perhaps when the image was built, so set its clock and size before handing it over.
  applied = wanted;
  const output = await runHidden(`${QUIETLY}sudo -n date -s @${Math.floor(Date.now() / 1000)} >/dev/null 2>&1; stty cols ${applied.cols} rows ${applied.rows}`);
  shellUser = promptUser(tail);
  send({ type: 'resized', ...applied });
  const bytes = new Uint8Array(output.slice(output.lastIndexOf(10) + 1));
  send({ type: 'output', bytes }, [bytes.buffer]);
  send({ type: 'prompt', value: true });
  release(); void fitTerminal();
}
globalThis.onmessage = async (event: MessageEvent<WorkerInput>) => {
  const message = event.data;
  try {
    if (message.type === 'start') { wanted = message.size; await start(message); }
    else if (message.type === 'resize') { wanted = { cols: message.cols, rows: message.rows }; await fitTerminal(); }
    else if (message.type === 'save') await save(message);
    else if (vm) input(message.text);
  } catch (error) { send({ type: 'error', message: error instanceof Error ? error.message : String(error), request: message.type === 'save' ? message.request : undefined }); }
};
globalThis.addEventListener('unhandledrejection', event => { event.preventDefault(); send({ type: 'error', message: 'Linux runtime failed: ' + String(event.reason) }); });
