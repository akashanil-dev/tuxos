// One shared store of Debian packages for every Linux Lab. A lab's apt asks for http://deb.debian.org/...; the
// emulator sends that here, and the first request for a file fetches it from Debian. Everyone after that gets
// the stored copy, so a package is downloaded and kept once however many people install it.
//
// This is not a proxy to the internet:
//   - only files apt needs from Debian 12 (i386) are allowed, checked against the whole path, and always from
//     deb.debian.org over https, with redirects refused;
//   - the store never grows past its limit: the files unused for longest are deleted first;
//   - each visitor has a limit on requests per minute and bytes per day.
// Labs don't have to trust the store: apt checks Debian's signature and every file's hash itself.

import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { open, rename, rm, utimes, type FileHandle } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { RateLimiter } from './rate-limit.ts';

const MIB = 1024 * 1024;
const UPSTREAM = 'https://deb.debian.org';
/** The largest single file. A lab has 128 MiB of memory, so it could not unpack anything bigger anyway. */
export const MAX_FILE_BYTES = 64 * MIB;
const DOWNLOAD_TIMEOUT = 120_000;
/** Signed release files change, so ask Debian again after this long. Everything else is named by its content or version. */
const RELEASE_FRESH = 60 * 60_000;
const MAX_DOWNLOADS = 6, MAX_WAITING = 200;
const DAY = 24 * 60 * 60_000;

const SUITES = '(?:debian/dists/bookworm(?:-updates)?|debian-security/dists/bookworm-security)';
const RELEASE = new RegExp(`^/${SUITES}/InRelease$`);
const INDEX = new RegExp(`^/${SUITES}/main/binary-(?:i386|all)/by-hash/SHA256/([a-f0-9]{64})$`);
const PACKAGE = /^\/(?:debian|debian-security)\/pool\/(?:updates\/)?main\/[a-z0-9]+\/[a-z0-9][a-z0-9+.-]*\/[A-Za-z0-9][A-Za-z0-9+.~_-]*_(?:i386|all)\.deb$/;

/** The Debian file an address names, or undefined when labs may not have it. */
export function debianPath(address: string | null): string | undefined {
  if (!address || address.length > 500) return undefined;
  // Take the path from the text itself: URL would tidy "/../" away before it could be refused.
  const raw = /^http:\/\/deb\.debian\.org(\/[^?#\\]*)$/.exec(address)?.[1];
  if (!raw) return undefined;
  let path: string;
  try { path = decodeURIComponent(raw); } catch { return undefined; }
  if (path.includes('..')) return undefined;
  return RELEASE.test(path) || INDEX.test(path) || PACKAGE.test(path) ? path : undefined;
}

export class StoreError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export interface StoredFile { handle: FileHandle; bytes: number; hit: boolean }
interface Entry { bytes: number; used: number }

export class PackageStore {
  private readonly directory: string;
  private readonly limitBytes: number;
  private readonly fetch: typeof globalThis.fetch;
  private readonly now: () => number;
  private readonly entries = new Map<string, Entry>();
  private readonly downloads = new Map<string, Promise<void>>();
  private readonly checked = new Map<string, number>();
  private stored = 0;
  private reserved = 0;
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(directory: string, limitBytes: number, fetch: typeof globalThis.fetch = globalThis.fetch, now: () => number = Date.now) {
    this.directory = directory;
    this.limitBytes = limitBytes;
    this.fetch = fetch;
    this.now = now;
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    for (const name of readdirSync(directory)) {
      const file = join(directory, name);
      if (/^[a-f0-9]{64}\.part$/.test(name)) rmSync(file, { force: true }); // Left by a stop mid-download.
      if (!/^[a-f0-9]{64}$/.test(name)) continue;
      const { size, mtimeMs } = statSync(file);
      this.entries.set(name, { bytes: size, used: mtimeMs });
      this.stored += size;
    }
  }

  get usage(): { bytes: number; files: number; limitBytes: number } {
    return { bytes: this.stored, files: this.entries.size, limitBytes: this.limitBytes };
  }

  /** Open a file for reading, fetching it from Debian first if needed. The caller closes the handle. */
  async open(path: string): Promise<StoredFile> {
    const key = createHash('sha256').update(path).digest('hex');
    const stale = RELEASE.test(path) && this.now() - (this.checked.get(key) ?? -Infinity) >= RELEASE_FRESH;
    const hit = this.entries.has(key) && !stale;
    if (!hit) {
      try { await this.download(key, path); }
      // Debian being unreachable shouldn't stop installs: an older signed list still works.
      catch (error) { if (!this.entries.has(key)) throw error; }
    }
    // An open file stays readable even if the store deletes it to make room.
    const handle = await open(join(this.directory, key), 'r').catch(() => undefined);
    const entry = this.entries.get(key);
    if (!handle || !entry) { await handle?.close(); throw new StoreError(503, 'The package store is busy. Try again.'); }
    entry.used = this.now();
    const used = new Date(entry.used);
    void utimes(join(this.directory, key), used, used).catch(() => undefined);
    return { handle, bytes: (await handle.stat()).size, hit };
  }

  /** One download per file, however many labs ask for it at once. */
  private download(key: string, path: string): Promise<void> {
    let running = this.downloads.get(key);
    if (!running) {
      running = this.turn(() => this.fetchFile(key, path)).finally(() => this.downloads.delete(key));
      this.downloads.set(key, running);
    }
    return running;
  }

  private async turn<T>(work: () => Promise<T>): Promise<T> {
    if (this.active >= MAX_DOWNLOADS) {
      if (this.waiting.length >= MAX_WAITING) throw new StoreError(503, 'The package store is busy. Try again.');
      await new Promise<void>((resolve) => this.waiting.push(resolve)); // The finishing download hands over its place.
    } else this.active++;
    try { return await work(); }
    finally {
      const next = this.waiting.shift();
      if (next) next(); else this.active--;
    }
  }

  private async fetchFile(key: string, path: string): Promise<void> {
    const signal = AbortSignal.timeout(DOWNLOAD_TIMEOUT);
    let response: Response;
    try { response = await this.fetch(UPSTREAM + path, { redirect: 'error', signal, headers: { 'accept-encoding': 'identity' } }); }
    catch { throw new StoreError(502, 'Debian could not be reached.'); }
    const bytes = Number(response.headers.get('content-length'));
    const refuse = async (status: number, message: string) => { await response.body?.cancel(); return new StoreError(status, message); };
    if (response.status === 404) throw await refuse(404, 'Debian does not have this file.');
    if (response.status !== 200 || !response.body || !Number.isSafeInteger(bytes) || bytes <= 0) throw await refuse(502, 'Debian sent an unexpected answer.');
    if (bytes > Math.min(MAX_FILE_BYTES, this.limitBytes)) throw await refuse(413, 'This package is too large for Linux Lab.');
    const target = join(this.directory, key), partial = `${target}.part`;
    this.reserved += bytes;
    try {
      await this.makeRoom(key);
      const file = await open(partial, 'w', 0o600);
      const hash = createHash('sha256');
      let received = 0;
      try {
        for await (const chunk of response.body) {
          received += chunk.byteLength;
          if (received > bytes) break;
          hash.update(chunk);
          await file.writeFile(chunk);
        }
      } finally { await file.close(); }
      const expected = INDEX.exec(path)?.[1];
      if (received !== bytes || (expected && hash.digest('hex') !== expected)) throw new StoreError(502, 'The download from Debian was incomplete.');
      await rename(partial, target);
      this.stored += bytes - (this.entries.get(key)?.bytes ?? 0);
      this.entries.set(key, { bytes, used: this.now() });
      this.checked.set(key, this.now());
    } catch (error) {
      await rm(partial, { force: true });
      throw error instanceof StoreError ? error : new StoreError(502, 'The download from Debian failed.');
    } finally { this.reserved -= bytes; }
  }

  /** Delete the files unused for longest until everything being downloaded fits. */
  private async makeRoom(keep: string): Promise<void> {
    while (this.stored + this.reserved > this.limitBytes) {
      let oldest: string | undefined;
      for (const [key, entry] of this.entries) if (key !== keep && (!oldest || entry.used < this.entries.get(oldest)!.used)) oldest = key;
      if (!oldest) throw new StoreError(503, 'The package store is busy. Try again.');
      this.stored -= this.entries.get(oldest)!.bytes;
      this.entries.delete(oldest);
      this.checked.delete(oldest);
      await rm(join(this.directory, oldest), { force: true });
    }
  }
}

/** How many bytes each visitor may still take today, kept in memory. */
export class DailyAllowance {
  private readonly limitBytes: number;
  private readonly now: () => number;
  private readonly taken = new Map<string, number>();
  private day = 0;
  constructor(limitBytes: number, now: () => number = Date.now) { this.limitBytes = limitBytes; this.now = now; }
  take(client: string, bytes: number): boolean {
    const today = Math.floor(this.now() / DAY);
    if (today !== this.day) { this.day = today; this.taken.clear(); }
    const total = (this.taken.get(client) ?? 0) + bytes;
    if (total > this.limitBytes) return false;
    this.taken.set(client, total);
    return true;
  }
}

export interface PackageService { store: PackageStore; requests: RateLimiter; allowance: DailyAllowance }

/** The service described by the environment, or undefined when it is switched off (no PACKAGE_STORE_PATH). */
export function packageService(env: NodeJS.ProcessEnv): PackageService | undefined {
  if (!env.PACKAGE_STORE_PATH) return undefined;
  const amount = (name: string, fallback: number) => {
    const value = Number(env[name] || fallback);
    if (!(value > 0)) throw new Error(`${name} must be a number above zero.`);
    return value;
  };
  return {
    store: new PackageStore(env.PACKAGE_STORE_PATH, amount('PACKAGE_STORE_GB', 5) * 1024 * MIB),
    requests: new RateLimiter(amount('PACKAGE_REQUESTS_PER_MINUTE', 300), 60_000),
    allowance: new DailyAllowance(amount('PACKAGE_MB_PER_DAY', 500) * MIB),
  };
}

/** GET /api/packages?url=http://deb.debian.org/... */
export async function handlePackages(service: PackageService | undefined, request: IncomingMessage, response: ServerResponse, address: string | null, client: string): Promise<void> {
  // The lab's network layer turns the x-package headers into the length and status text that apt expects.
  const refuse = (status: number, reason: string) => {
    const body = `${reason}\n`;
    response.writeHead(status, {
      'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store',
      'x-package-length': Buffer.byteLength(body), 'x-package-reason': reason.replace(/\.$/, ''),
    });
    response.end(body);
  };
  if (!service) return refuse(503, 'Online packages are switched off.');
  if (request.method !== 'GET') return refuse(405, 'Only GET is supported.');
  const path = debianPath(address);
  if (!path) return refuse(403, 'Linux Lab can only reach Debian packages.');
  if (!service.requests.allow(client)) return refuse(429, 'Too many package requests. Wait a minute and try again.');
  let file: StoredFile;
  try { file = await service.store.open(path); }
  catch (error) {
    if (error instanceof StoreError) return refuse(error.status, error.message);
    throw error;
  }
  try {
    if (!service.allowance.take(client, file.bytes)) return refuse(429, 'Daily package download limit reached. Try again tomorrow.');
    response.writeHead(200, {
      'content-type': 'application/octet-stream', 'content-length': file.bytes, 'cache-control': 'no-store',
      'x-content-type-options': 'nosniff', 'x-package-store': file.hit ? 'hit' : 'miss', 'x-package-length': file.bytes,
    });
    // The visitor closing the lab mid-download is not an error.
    await pipeline(file.handle.createReadStream({ autoClose: false }), response).catch(() => response.destroy());
  } finally { await file.handle.close(); }
}
