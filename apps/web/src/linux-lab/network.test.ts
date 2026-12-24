import { describe, expect, it, vi } from 'vitest';
import type { V86 } from 'v86';
import { CATALOGUE, connectPackages } from './network';

const DEB = 'http://deb.debian.org/debian/pool/main/s/sl/sl_5.02-1_i386.deb';
function connect(store: (address: string) => Promise<Response>) {
  const adapter = {
    fetch: async (_url: string, _options: RequestInit): Promise<Response> => { throw new Error('went around the store'); },
    // As v86 writes it.
    form_response_head: (status: number, text: string, headers: Headers) =>
      new TextEncoder().encode([`HTTP/1.1 ${status} ${text}`, ...[...headers].map(([key, value]) => `${key}: ${value}`)].join('\r\n')),
  };
  const catalogue = vi.fn(async (_asset: string) => new TextEncoder().encode('signed').buffer as ArrayBuffer);
  connectPackages({ network_adapter: adapter } as unknown as V86, { catalogue, store });
  const head = (response: Response) => {
    const headers = new Headers(response.headers); headers.delete('content-length'); // v86 drops it.
    return new TextDecoder().decode(adapter.form_response_head(response.status, response.statusText, headers));
  };
  return { ask: (address: string, method = 'GET') => adapter.fetch(address, { method }), head, catalogue };
}

describe('the lab network', () => {
  it('serves the catalogue from the image and everything else through the store', async () => {
    const store = vi.fn(async () => new Response('package', { headers: { 'x-package-length': '7' } }));
    const { ask, head, catalogue } = connect(store);
    const list = await ask(`${CATALOGUE}InRelease`);
    expect(await list.text()).toBe('signed');
    expect(head(list)).toContain('content-length: 6');
    expect(catalogue).toHaveBeenCalledWith('apt-InRelease');
    expect((await ask(`${CATALOGUE}../secret`)).status).toBe(404);
    expect(store).not.toHaveBeenCalled();
    const deb = await ask(DEB);
    expect(store).toHaveBeenCalledWith(DEB);
    expect(head(deb)).toMatch(/^HTTP\/1\.1 200 OK[\s\S]*content-length: 7/);
    expect(head(deb)).not.toContain('x-package');
  });
  it('gives apt a reason when a download is refused or the store is down', async () => {
    const limited = connect(async () => new Response('x', { status: 429, headers: { 'x-package-length': '1', 'x-package-reason': 'Daily limit reached' } }));
    expect(limited.head(await limited.ask(DEB))).toContain('HTTP/1.1 429 Daily limit reached');
    const down = connect(async () => { throw new Error('offline'); });
    expect(down.head(await down.ask(DEB))).toContain('HTTP/1.1 502 The package store could not be reached');
    expect((await down.ask(DEB, 'POST')).status).toBe(405);
  });
  it('refuses a runtime without the hooks it needs', () => {
    expect(() => connectPackages({} as V86, { catalogue: vi.fn(), store: vi.fn() })).toThrow('no network support');
  });
});
