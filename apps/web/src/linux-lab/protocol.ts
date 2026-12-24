export const RUNTIME = '0.5.494+g3d290f2';
export const MIB = 1024 * 1024;
/** The most one machine may take, in memory and compressed. With every bundled program it is about 310 and 96 MiB. */
export const MAX_RAW_BYTES = 512 * MIB, MAX_SAVE_BYTES = 160 * MIB;
export const isTerminalReply = (text: string) => /^\x1b\[\d+;\d+R$/.test(text);
/** Whose shell is waiting, in our images: “tux” or “root”. */
export const promptUser = (text: string) => /(tux|root)@linux-lab:[^\r\n]*[#$] $/.exec(text)?.[1];
export const isShellPrompt = (text: string) => /linux-lab:[^\r\n]*[#$] $/.test(text);
export const isPasswordSetupPrompt = (text: string) => /(?:^|[\r\n])New password: $/.test(text);
// v86 serial0_send consumes bytes in a JS string, not Unicode code points.
export const terminalBytes = (text: string) => Array.from(new TextEncoder().encode(text), byte => String.fromCharCode(byte)).join('');
export interface LabManifest {
  schema: 1;
  id: string;
  runtime: string;
  loginUser?: 'tux'; // Absent in older root-only images and saves.
  sudoAuth?: 'password'; // Absent in older passwordless/root-only images.
  /** Has a network card that reaches Debian packages, and the online catalogue among its assets. */
  network?: 'packages';
  memoryMiB: 128;
  maxSaveMiB: 64;
  baseUrl: string;
  objectsUrl: '/linux-lab/objects/';
  assets: Record<string, { bytes: number; sha256: string }>;
  /** A machine that has already started, so a new workspace opens in moments. It has no password. */
  ready?: { name: string; bytes: number; sha256: string; rawBytes: number };
}
export const ASSETS = ['fs.json', 'vmlinuz-virt', 'initramfs-virt', 'seabios.bin', 'catalog.json'] as const;
const NETWORK_ASSETS = ['apt-InRelease', 'apt-Packages.gz'];
export function validateManifest(value: unknown): LabManifest {
  const m = value as LabManifest;
  if (!m || m.schema !== 1 || !/^(?:debian-12|alpine-3\.22)-[a-f0-9]{20}$/.test(m.id) || m.runtime !== RUNTIME ||
    (m.loginUser !== undefined && m.loginUser !== 'tux') || (m.sudoAuth !== undefined && (m.sudoAuth !== 'password' || m.loginUser !== 'tux')) || (m.network !== undefined && m.network !== 'packages') || m.memoryMiB !== 128 || m.maxSaveMiB !== 64 || m.baseUrl !== `/linux-lab/${m.id}/` || m.objectsUrl !== '/linux-lab/objects/' || !m.assets ||
    [...ASSETS, ...(m.network ? NETWORK_ASSETS : [])].some(name => !Number.isSafeInteger(m.assets[name]?.bytes) || m.assets[name]!.bytes <= 0 || m.assets[name]!.bytes > 32 * MIB || !/^[a-f0-9]{64}$/.test(m.assets[name]!.sha256))) {
    throw new Error('This Linux image is missing, incompatible, or has an invalid manifest. Rebuild it with npm run linux-lab:build.');
  }
  if (m.ready !== undefined && (!/^ready-[a-f0-9]{20}\.bin$/.test(m.ready.name) || !Number.isSafeInteger(m.ready.bytes) || m.ready.bytes <= 0 || m.ready.bytes > 64 * MIB ||
    !Number.isSafeInteger(m.ready.rawBytes) || m.ready.rawBytes > MAX_RAW_BYTES || !/^[a-f0-9]{64}$/.test(m.ready.sha256))) throw new Error('The ready-made Linux machine is invalid. Rebuild it with npm run linux-lab:build.');
  return m;
}
/** The image a machine resumed from: it keeps the disk but never asks for a password. */
export const readyImage = ({ sudoAuth: _password, ready: _ready, ...image }: LabManifest): LabManifest => image;
export type WorkerInput =
  | { type: 'start'; manifest: LabManifest; origin: string; state?: ArrayBuffer; size: TerminalSize }
  | { type: 'input'; text: string }
  | ({ type: 'resize' } & TerminalSize)
  /** Keep the machine in this browser. `closing` ends a program that is still running first, as closing a terminal does. */
  | { type: 'save'; request: number; user: string; manifest: LabManifest; closing: boolean };
export interface TerminalSize { cols: number; rows: number }
export type WorkerOutput =
  | { type: 'output'; bytes: Uint8Array }
  | { type: 'ready' }
  /** Downloading the ready-made machine. */
  | { type: 'progress'; loaded: number; total: number }
  /** The ready-made machine was unavailable, so Linux is starting from the beginning. */
  | { type: 'cold' }
  | { type: 'password-setup' }
  | { type: 'prompt'; value: boolean }
  /** Linux now uses this terminal size. */
  | ({ type: 'resized' } & TerminalSize)
  /** The visitor left the shell with `exit`. */
  | { type: 'logout' }
  | { type: 'saved'; request: number; bytes: number }
  | { type: 'error'; message: string; request?: number };

/** Limit decompression before allocating a complete VM snapshot. */
export async function decompressState(data: ArrayBuffer): Promise<ArrayBuffer> {
  if (data.byteLength > MAX_SAVE_BYTES) throw new Error('Saved session exceeds 160 MiB.');
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > MAX_RAW_BYTES) throw new Error('Expanded session exceeds the memory budget.');
      chunks.push(part.value);
    }
  } finally { await reader.cancel(); }
  return new Blob(chunks).arrayBuffer();
}
