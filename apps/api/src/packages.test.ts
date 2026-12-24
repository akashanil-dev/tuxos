import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DailyAllowance, debianPath, handlePackages, packageService, PackageStore, type PackageService } from './packages.ts';
import { RateLimiter } from './rate-limit.ts';

const DEBIAN = 'http://deb.debian.org';
const deb = (name: string) => `/debian/pool/main/${name[0]}/${name}/${name}_1.0-1_i386.deb`;
const RELEASE = '/debian/dists/bookworm/InRelease';

let directory: string;
beforeEach(() => { directory = mkdtempSync(join(tmpdir(), 'tuxos-packages-')); });
afterEach(() => rmSync(directory, { recursive: true, force: true }));

/** A stand-in for Debian that serves 100 bytes for any file. */
const debian = (bytes = 100) => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
  new Response(new Uint8Array(bytes), { headers: { 'content-length': String(bytes) } }));
async function take(store: PackageStore, path: string) {
  const file = await store.open(path);
  try { return { hit: file.hit, bytes: (await file.handle.readFile()).length }; } finally { await file.handle.close(); }
}

describe('what labs may ask for', () => {
  it('allows the files apt needs', () => {
    const hash = 'a'.repeat(64);
    for (const path of [RELEASE, '/debian/dists/bookworm-updates/InRelease', '/debian-security/dists/bookworm-security/InRelease',
      `/debian/dists/bookworm/main/binary-i386/by-hash/SHA256/${hash}`, deb('tree'),
      '/debian-security/pool/updates/main/o/openssl/libssl3_3.0.1-1~deb12u2_i386.deb', '/debian/pool/main/libx/libxml2/libxml2_2.9_all.deb']) {
      expect(debianPath(DEBIAN + path)).toBe(path);
    }
    expect(debianPath(`${DEBIAN}/debian/pool/main/g/gcc-12/libstdc%2b%2b6_12.2_i386.deb`)).toBe('/debian/pool/main/g/gcc-12/libstdc++6_12.2_i386.deb');
  });
  it('refuses everything else', () => {
    for (const address of [null, '', 'http://example.com/', `https://deb.debian.org${RELEASE}`, `http://deb.debian.org.evil.test${RELEASE}`,
      `http://deb.debian.org:81${RELEASE}`, `http://user@deb.debian.org${RELEASE}`, `http://evil.test/#${DEBIAN}${RELEASE}`,
      `${DEBIAN}/debian/pool/main/t/tree/../../../../x_i386.deb`, `${DEBIAN}/debian/pool/main/t/tree/%2e%2e/x_i386.deb`,
      `${DEBIAN}${deb('tree')}?x=1`, `${DEBIAN}/debian/pool/main/t/tree/tree_1_amd64.deb`, `${DEBIAN}/debian/dists/sid/InRelease`,
      `${DEBIAN}/debian/ls-lR.gz`, `${DEBIAN}/debian/%`, `${DEBIAN}/debian/pool/main/t/tree/tree_1_i386.deb%0a`]) {
      expect(debianPath(address), String(address)).toBeUndefined();
    }
  });
});

describe('the shared store', () => {
  it('fetches a file once however many labs ask, and remembers it after a restart', async () => {
    const fetch = debian();
    const store = new PackageStore(directory, 1000, fetch);
    const all = await Promise.all([1, 2, 3].map(() => take(store, deb('tree'))));
    expect(all.every((file) => file.bytes === 100)).toBe(true);
    expect(await take(store, deb('tree'))).toEqual({ hit: true, bytes: 100 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]![0])).toBe(`https://deb.debian.org${deb('tree')}`);
    expect(fetch.mock.calls[0]![1]?.redirect).toBe('error');
    writeFileSync(join(directory, `${'b'.repeat(64)}.part`), 'half a file');
    const restarted = new PackageStore(directory, 1000, fetch);
    expect(restarted.usage).toEqual({ bytes: 100, files: 1, limitBytes: 1000 });
    expect((await take(restarted, deb('tree'))).hit).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(readdirSync(directory)).toHaveLength(1);
  });
  it('stays within its limit by deleting what has gone unused longest', async () => {
    let now = 1000;
    const store = new PackageStore(directory, 250, debian(), () => ++now);
    await take(store, deb('aaa')); await take(store, deb('bbb')); await take(store, deb('aaa'));
    await take(store, deb('ccc'));
    expect(store.usage).toMatchObject({ bytes: 200, files: 2 });
    expect((await take(store, deb('aaa'))).hit).toBe(true);
    expect((await take(store, deb('bbb'))).hit).toBe(false);
    // Several at once can never overfill it either.
    await Promise.allSettled(['d1', 'e2', 'f3', 'g4'].map((name) => take(store, deb(name))));
    expect(store.usage.bytes).toBeLessThanOrEqual(250);
    expect(readdirSync(directory).length).toBe(store.usage.files);
  });
  it('keeps nothing from a cut-off, damaged, oversized or missing file', async () => {
    const answer = (body: Uint8Array<ArrayBuffer>, length: number, status = 200) => async () => new Response(body, { status, headers: { 'content-length': String(length) } });
    const index = `/debian/dists/bookworm/main/binary-i386/by-hash/SHA256/${createHash('sha256').update('real').digest('hex')}`;
    const cases = [
      [answer(new Uint8Array(50), 100), deb('tree'), 502], [answer(new Uint8Array(4), 4), index, 502],
      [answer(new Uint8Array(1), 2000), deb('tree'), 413], [answer(new Uint8Array(1), 1, 404), deb('tree'), 404],
      [async () => { throw new Error('offline'); }, deb('tree'), 502],
    ] as const;
    for (const [fetch, path, status] of cases) {
      const store = new PackageStore(directory, 1000, fetch);
      await expect(store.open(path)).rejects.toMatchObject({ status });
      expect(store.usage.bytes).toBe(0);
      expect(readdirSync(directory)).toEqual([]);
    }
  });
  it('asks for a fresh release file every hour, but keeps the old one while Debian is unreachable', async () => {
    let now = 1_000_000, online = true;
    const good = debian();
    const store = new PackageStore(directory, 1000, async (url) => { if (!online) throw new Error('offline'); return good(url); }, () => now);
    await take(store, RELEASE); await take(store, RELEASE);
    expect(good).toHaveBeenCalledTimes(1);
    now += 61 * 60_000;
    await take(store, RELEASE);
    expect(good).toHaveBeenCalledTimes(2);
    expect(store.usage.bytes).toBe(100);
    now += 61 * 60_000; online = false;
    expect((await take(store, RELEASE)).bytes).toBe(100);
  });
  it('downloads only a few files at a time', async () => {
    let running = 0, most = 0;
    const store = new PackageStore(directory, 100_000, async () => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
      return new Response(new Uint8Array(1), { headers: { 'content-length': '1' } });
    });
    await Promise.all(Array.from({ length: 20 }, (_, i) => take(store, deb(`p${i}`))));
    expect(most).toBeLessThanOrEqual(6);
    expect(store.usage.files).toBe(20);
  });
});

describe('the address labs use', () => {
  let server: Server | undefined;
  afterEach(() => { server?.close(); server = undefined; });
  async function serve(service: PackageService | undefined) {
    server = createServer((request, response) => {
      void handlePackages(service, request, response, new URL(request.url!, 'http://x').searchParams.get('url'), 'visitor');
    });
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/packages?url=`;
    return (path: string, init?: RequestInit) => fetch(base + encodeURIComponent(DEBIAN + path), init);
  }
  it('serves packages, and says no to other addresses, methods and heavy use', async () => {
    const ask = await serve({ store: new PackageStore(directory, 1000, debian()), requests: new RateLimiter(5, 60_000), allowance: new DailyAllowance(250) });
    const first = await ask(deb('tree'));
    expect([first.status, first.headers.get('x-package-store'), (await first.arrayBuffer()).byteLength]).toEqual([200, 'miss', 100]);
    expect((await ask(deb('tree'))).headers.get('x-package-store')).toBe('hit');
    expect((await ask('/etc/passwd')).status).toBe(403);
    expect((await ask(deb('tree'), { method: 'POST' })).status).toBe(405);
    const daily = await ask(deb('tree'));
    expect([daily.status, await daily.text()]).toEqual([429, 'Daily package download limit reached. Try again tomorrow.\n']);
    await ask(deb('tree')); await ask(deb('tree'));
    expect(await (await ask(deb('tree'))).text()).toContain('Too many package requests');
  });
  it('is off unless a folder is set', async () => {
    expect(packageService({})).toBeUndefined();
    expect(() => packageService({ PACKAGE_STORE_PATH: directory, PACKAGE_STORE_GB: 'lots' })).toThrow('PACKAGE_STORE_GB');
    expect(packageService({ PACKAGE_STORE_PATH: directory })!.store.usage.limitBytes).toBe(5 * 1024 ** 3);
    expect((await (await serve(undefined))(deb('tree'))).status).toBe(503);
  });
  it('gives the allowance back the next day', () => {
    let now = 0;
    const allowance = new DailyAllowance(100, () => now);
    expect([allowance.take('a', 100), allowance.take('a', 1), allowance.take('b', 1)]).toEqual([true, false, true]);
    now += 24 * 60 * 60_000;
    expect(allowance.take('a', 1)).toBe(true);
  });
});
