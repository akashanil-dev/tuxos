import { decompressState, MAX_RAW_BYTES, MAX_SAVE_BYTES, MIB, validateManifest, type LabManifest } from './protocol';

export interface LabSave { user: string; manifest: LabManifest; data: ArrayBuffer; savedAt: number; rawBytes: number }
const DATABASE = 'tuxos-linux-lab-v1';
const TOTAL_LIMIT = 640 * MIB;
export function acquireProfileLock(user: string): Promise<() => void> {
  if (!navigator.locks) return Promise.reject(new Error('Linux Lab needs a secure browser with Web Locks support.'));
  return new Promise((resolve, reject) => {
    void navigator.locks.request(`tuxos-linux-lab:${user}`, { ifAvailable: true }, async lock => {
      if (!lock) { reject(new Error('This Linux workspace is open in another tab. Close it there first.')); return; }
      await new Promise<void>(unlock => resolve(unlock));
    }).catch(reject);
  });
}
export function checkSaveBudget(user: string, bytes: number, existing: Array<{ user: string; bytes: number }>): void {
  if (bytes > MAX_SAVE_BYTES) throw new Error('Saved session exceeds 160 MiB.');
  if (existing.filter(item => item.user !== user).reduce((sum, item) => sum + item.bytes, bytes) > TOTAL_LIMIT) {
    throw new Error('Linux Lab saves in this browser have reached the 640 MiB limit. Start over in one of them to make room.');
  }
}
async function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let blocked = false;
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('sessions', { keyPath: 'user' });
    request.onsuccess = () => { if (blocked) request.result.close(); else resolve(request.result); };
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(new Error('Close other TuxOS tabs to open Linux storage.')); };
  });
}
export async function readSave(user: string): Promise<LabSave | undefined> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('sessions').objectStore('sessions').get(user);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
export async function writeSave(save: LabSave): Promise<void> {
  validateManifest(save.manifest);
  checkSaveBudget(save.user, save.data.byteLength, []);
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('sessions', 'readwrite');
      const store = tx.objectStore('sessions');
      let problem: Error | undefined;
      const all = store.getAll();
      all.onsuccess = () => {
        try {
          checkSaveBudget(save.user, save.data.byteLength, (all.result as LabSave[]).map(item => ({ user: item.user, bytes: item.data.byteLength })));
          store.put(save);
        } catch (cause) { problem = cause as Error; tx.abort(); }
      };
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(problem ?? (tx.error?.name === 'QuotaExceededError' ? new Error('This browser has no room left to keep your Linux machine.') : tx.error) ?? new Error('Could not save locally. The previous save has been kept.'));
    });
  } finally { db.close(); }
}
export async function deleteSave(user: string): Promise<void> {
  const db = await open();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('sessions', 'readwrite');
    tx.objectStore('sessions').delete(user);
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error);
  }); } finally { db.close(); }
}

const MAGIC = 'TUXLAB1\n';
export function exportSave(save: LabSave): Blob {
  const json = new TextEncoder().encode(JSON.stringify({ manifest: save.manifest, savedAt: save.savedAt, rawBytes: save.rawBytes }));
  const header = new ArrayBuffer(4); new DataView(header).setUint32(0, json.length);
  return new Blob([MAGIC, header, json, save.data], { type: 'application/octet-stream' });
}
export async function importSave(file: Blob, user: string): Promise<LabSave> {
  if (file.size > MAX_SAVE_BYTES + 8192 || file.size < 13) throw new Error('Invalid backup size.');
  const header = await file.slice(0, 12).arrayBuffer();
  if (new TextDecoder().decode(header.slice(0, 8)) !== MAGIC) throw new Error('Choose a Linux Lab .tuxlab backup.');
  const size = new DataView(header).getUint32(8);
  if (size > 8000 || 12 + size >= file.size) throw new Error('Invalid backup header.');
  const info = JSON.parse(await file.slice(12, 12 + size).text());
  const manifest = validateManifest(info.manifest);
  if (!Number.isSafeInteger(info.rawBytes) || info.rawBytes <= 0 || info.rawBytes > MAX_RAW_BYTES) throw new Error('Invalid session memory size.');
  const data = await file.slice(12 + size).arrayBuffer();
  const raw = await decompressState(data);
  if (raw.byteLength !== info.rawBytes || raw.byteLength < 16) throw new Error('Invalid Linux session size.');
  const stateHeader = new DataView(raw);
  if (stateHeader.getInt32(0, true) !== -2039052682 || stateHeader.getInt32(4, true) !== 6 || stateHeader.getInt32(8, true) !== raw.byteLength) throw new Error('This backup does not contain a compatible Linux session. The current save has not been replaced.');
  const infoLength = stateHeader.getInt32(12, true);
  if (infoLength <= 0 || 16 + infoLength > raw.byteLength) throw new Error('Truncated Linux session.');
  const stateInfo = JSON.parse(new TextDecoder().decode(raw.slice(16, 16 + infoLength)));
  const buffersStart = Math.ceil((16 + infoLength) / 4) * 4;
  if (!Array.isArray(stateInfo.state) || !Array.isArray(stateInfo.buffer_infos) || stateInfo.buffer_infos.some((buffer: { offset: number; length: number }) => !Number.isSafeInteger(buffer?.offset) || !Number.isSafeInteger(buffer?.length) || buffer.offset < 0 || buffer.length < 0 || buffersStart + buffer.offset + buffer.length > raw.byteLength)) throw new Error('Invalid Linux session buffers.');
  return { user, manifest, data, savedAt: Date.now(), rawBytes: info.rawBytes };
}
