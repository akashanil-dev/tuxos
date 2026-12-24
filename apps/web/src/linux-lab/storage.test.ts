// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { gzipSync } from 'node:zlib';
import { acquireProfileLock, checkSaveBudget, deleteSave, exportSave, importSave, readSave, writeSave, type LabSave } from './storage';
import { ASSETS, decompressState, isTerminalReply, isShellPrompt, isPasswordSetupPrompt, promptUser, terminalBytes, MIB, RUNTIME, validateManifest, type LabManifest } from './protocol';

const id = 'debian-12-' + 'a'.repeat(20);
const manifest: LabManifest = { schema: 1, id, runtime: RUNTIME, memoryMiB: 128, maxSaveMiB: 64, baseUrl: `/linux-lab/${id}/`, objectsUrl: '/linux-lab/objects/', assets: Object.fromEntries(ASSETS.map(name => [name, { bytes: 123, sha256: 'b'.repeat(64) }])) };
function save(user = 'ada'): LabSave {
  const info = new TextEncoder().encode(JSON.stringify({ state: [], buffer_infos: [] }));
  const raw = new ArrayBuffer(16 + info.length);
  new Int32Array(raw, 0, 4).set([-2039052682, 6, raw.byteLength, info.length]);
  new Uint8Array(raw, 16).set(info);
  const compressed = gzipSync(new Uint8Array(raw));
  return { user, manifest, rawBytes: raw.byteLength, savedAt: 1, data: Uint8Array.from(compressed).buffer };
}
beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()));

describe('Linux Lab private saves', () => {
  it('keeps profiles separate and deletes only the requested save', async () => {
    await writeSave(save()); await writeSave(save('grace'));
    await deleteSave('ada');
    expect(await readSave('ada')).toBeUndefined();
    expect((await readSave('grace'))?.user).toBe('grace');
  });
  it('roundtrips a portable backup into the current profile', async () => {
    const original = save();
    const imported = await importSave(exportSave(original), 'grace');
    expect(imported.data).toEqual(original.data);
    expect(imported.user).toBe('grace');
    await writeSave(imported);
    expect((await readSave('grace'))?.manifest.id).toBe(id);
  });
  it('rejects corruption and incompatible images without replacing a healthy save', async () => {
    const original = save(); await writeSave(original);
    const bytes = new Uint8Array(await exportSave(original).arrayBuffer()); bytes[bytes.length - 8]! ^= 0xff;
    await expect(importSave(new Blob([bytes]), 'ada')).rejects.toThrow();
    await expect(writeSave({ ...original, manifest: { ...manifest, runtime: 'other' } })).rejects.toThrow(/incompatible/);
    expect((await readSave('ada'))?.data).toEqual(original.data);
    await expect(importSave(new Blob(['not a backup at all']), 'ada')).rejects.toThrow(/backup/);
  });
  it('counts replacement saves once and enforces individual and aggregate budgets', () => {
    const existing = ['ada', 'grace', 'alan', 'linus'].map(user => ({ user, bytes: 160 * MIB }));
    expect(() => checkSaveBudget('ada', 160 * MIB, existing)).not.toThrow();
    expect(() => checkSaveBudget('new', 1, existing)).toThrow(/640 MiB/);
    expect(() => checkSaveBudget('ada', 160 * MIB + 1, [])).toThrow(/160 MiB/);
  });
  it('bounds decompression before loading a VM', async () => {
    await expect(decompressState(new ArrayBuffer(160 * MIB + 1))).rejects.toThrow(/160 MiB/);
    await expect(decompressState(new ArrayBuffer(8))).rejects.toThrow();
  });
  it('locks running sessions, imports and deletes by profile across tabs', async () => {
    const held = new Set<string>();
    vi.stubGlobal('navigator', { locks: { request: async (name: string, _options: unknown, callback: (lock: object | null) => Promise<void>) => {
      if (held.has(name)) return callback(null);
      held.add(name); try { await callback({}); } finally { held.delete(name); }
    } } });
    const release = await acquireProfileLock('ada');
    await expect(acquireProfileLock('ada')).rejects.toThrow(/another tab/);
    const releaseOther = await acquireProfileLock('grace'); releaseOther(); release();
    await vi.waitFor(() => expect(held.size).toBe(0));
    (await acquireProfileLock('ada'))();
  });
});
describe('Linux image protocol', () => {
  it('accepts only pinned, same-origin image locations and bounded assets', () => {
    expect(validateManifest(manifest)).toBe(manifest);
    for (const change of [{ baseUrl: 'https://example.org/' }, { objectsUrl: '../other/' }, { memoryMiB: 1024 }, { assets: {} }]) expect(() => validateManifest({ ...manifest, ...change })).toThrow();
    expect(() => validateManifest(null)).toThrow();
  });
  it('keeps old Alpine backups readable without treating them as Debian', () => {
    const legacyId = 'alpine-3.22-' + 'b'.repeat(20);
    expect(validateManifest({ ...manifest, id: legacyId, baseUrl: `/linux-lab/${legacyId}/` }).id).toBe(legacyId);
    expect(() => validateManifest({ ...manifest, id: legacyId })).toThrow();
  });
  it('preserves the login mode in new backups while accepting root-only saves', async () => {
    const original = save();
    original.manifest = { ...manifest, loginUser: 'tux', sudoAuth: 'password' };
    const imported = await importSave(exportSave(original), 'grace');
    expect(imported.manifest.loginUser).toBe('tux');
    expect(imported.manifest.sudoAuth).toBe('password');
    expect(validateManifest(manifest).loginUser).toBeUndefined();
    expect(() => validateManifest({ ...manifest, loginUser: 'root' })).toThrow();
    expect(() => validateManifest({ ...manifest, sudoAuth: 'password' })).toThrow();
    expect(() => validateManifest({ ...manifest, loginUser: 'tux', sudoAuth: 'unknown' })).toThrow();
  });
  it('allows setup input without treating a password prompt as a shell or altering Unicode input', () => {
    expect(isPasswordSetupPrompt('Welcome\r\nNew password: ')).toBe(true);
    expect(isPasswordSetupPrompt('Retype new password: ')).toBe(false);
    expect(isShellPrompt('New password: ')).toBe(false);
    const input = 'Päss-🔐\r';
    expect(Uint8Array.from(terminalBytes(input), char => char.charCodeAt(0))).toEqual(new TextEncoder().encode(input));
    expect(terminalBytes('sudo -k\r')).toBe('sudo -k\r');
  });
  it('recognizes normal-user, sudo login and legacy prompts without enabling input mid-command', () => {
    for (const prompt of ['tux@linux-lab:~$ ', 'root@linux-lab:~# ', 'linux-lab:/root# ']) expect(isShellPrompt(prompt)).toBe(true);
    for (const output of ['[sudo] password for tux: ', 'tux@linux-lab:~$ sudo apt install tree\r\nUnpacking tree', 'Progress: [90%]']) expect(isShellPrompt(output)).toBe(false);
  });
  it('does not mistake terminal cursor responses for user edits', () => {
    expect(isTerminalReply('\x1b[24;12R')).toBe(true);
    expect(isTerminalReply('apt install nano\r')).toBe(false);
    expect(isTerminalReply('\x1b[A')).toBe(false);
  });
  it('tells whose shell is waiting, past the control code before the prompt', () => {
    expect(promptUser('\x1b[?2004htux@linux-lab:~$ ')).toBe('tux');
    expect(promptUser('\x1b[?2004hroot@linux-lab:~# ')).toBe('root');
  });
});
