import type { V86 } from 'v86';

/** The network card labs get, and the kernel option that loads its driver. */
export const NETWORK_CARD = { type: 'virtio' as const, relay_url: 'fetch' };
export const NETWORK_CMDLINE = ' modules=virtio_net';
/** The list of packages offered online. It is part of the image, not the store: see scripts/linux-lab/online.py. */
export const CATALOGUE = 'http://deb.debian.org/debian/tuxos/';
export const CATALOGUE_ASSETS = { InRelease: 'apt-InRelease', 'Packages.gz': 'apt-Packages.gz' } as const;

interface FetchAdapter {
  fetch(url: string, options: RequestInit): Promise<Response>;
  form_response_head(status: number, text: string, headers: Headers): Uint8Array;
}

const refusal = (status: number, reason: string) => new Response(`${reason}\n`, { status, headers: {
  'content-type': 'text/plain', 'x-package-length': String(reason.length + 1), 'x-package-reason': reason } });

/**
 * Answer the guest's web requests: the catalogue from the image, anything else through `store`, which only knows
 * Debian packages (apps/api/src/packages.ts). Nothing the guest does can reach another address.
 *
 * v86 removes Content-Length from what it passes on, and apt refuses an answer without a length, so put back the
 * one repeated in a header of our own. The reason for a refusal comes the same way, because HTTP/2 has no status
 * text and apt shows it to the learner.
 */
export function connectPackages(vm: V86, sources: { catalogue(asset: string): Promise<ArrayBuffer>; store(address: string): Promise<Response> }): void {
  const adapter = (vm as unknown as { network_adapter?: FetchAdapter }).network_adapter;
  if (typeof adapter?.form_response_head !== 'function' || typeof adapter.fetch !== 'function') throw new Error('The Linux runtime has no network support.');
  const formHead = adapter.form_response_head;
  adapter.form_response_head = function (status, text, headers) {
    const length = headers.get('x-package-length');
    if (length && /^\d+$/.test(length)) headers.set('content-length', length);
    const reason = headers.get('x-package-reason');
    for (const name of ['x-package-length', 'x-package-reason', 'x-fetch-resp-url', 'x-was-fetch-redirected']) headers.delete(name);
    return formHead.call(this, status, reason || text || (status === 200 ? 'OK' : 'Error'), headers);
  };
  adapter.fetch = async (address, options) => {
    if (options.method !== 'GET') return refusal(405, 'Linux Lab can only download Debian packages');
    try {
      if (!address.startsWith(CATALOGUE)) return await sources.store(address);
      const asset = Object.entries(CATALOGUE_ASSETS).find(([name]) => address === CATALOGUE + name)?.[1];
      if (!asset) return refusal(404, 'Not found');
      const data = await sources.catalogue(asset);
      return new Response(data, { headers: { 'x-package-length': String(data.byteLength) } });
    } catch { return refusal(502, 'The package store could not be reached'); }
  };
}
/** The store, as the lab's browser worker reaches it. It needs nothing about the visitor, so the account's cookie stays out. */
export const packageStore = (origin: string) => (address: string): Promise<Response> =>
  fetch(`${origin}/api/packages?url=${encodeURIComponent(address)}`, { credentials: 'omit', cache: 'no-store' });
