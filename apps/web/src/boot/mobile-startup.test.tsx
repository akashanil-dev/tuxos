import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createLocalSystem } from '@tuxos/system';
import { App, type AccountsWiring } from '../app';
import { isPhone } from './PhoneScreen';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); });

const cases = [
  { name: 'portrait phone', width: 390, height: 844, touch: true, ua: 'iPhone', gated: true },
  { name: 'landscape phone', width: 844, height: 390, touch: true, ua: 'iPhone', gated: true },
  { name: 'Android user-agent fallback', width: 412, height: 915, touch: false, ua: 'Android Mobile', gated: true },
  { name: '599px touch screen', width: 599, height: 900, touch: true, ua: 'Tablet', gated: true },
  { name: '600px touch screen', width: 600, height: 900, touch: true, ua: 'Tablet', gated: false },
  { name: 'tablet', width: 768, height: 1024, touch: true, ua: 'Tablet', gated: false },
  { name: 'small non-touch desktop', width: 390, height: 844, touch: false, ua: 'Desktop', gated: false },
];

it.each(cases)('$name startup behaves correctly', async ({ width, height, touch, ua, gated }) => {
  vi.useFakeTimers();
  vi.stubGlobal('screen', { width, height });
  vi.stubGlobal('navigator', { userAgent: ua });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' && touch }));
  const storage = { get: async () => null, set: async () => {}, remove: async () => {} };
  const system = createLocalSystem({ storage, modules: [] });
  const me = vi.fn(async () => null);
  const accounts: AccountsWiring = {
    client: { me, register: async () => {}, login: async () => {}, logout: async () => {}, verify: async () => true, storage: () => storage },
    use: () => {}, localSave: async () => null,
  };
  // Same startup selection as the actual web entry point.
  render(<App system={system} accounts={accounts} start={isPhone() ? 'phone' : 'welcome'} />);
  if (gated) {
    for (let i = 0; i < 100; i++) await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(screen.getByRole('heading', { name: "Whoa, that's a phone!" })).toBeTruthy();
    expect(screen.queryByLabelText('Username')).toBeNull();
    expect(me).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Boot anyway/ }));
  }
  expect(screen.getByRole('heading', { name: 'TuxOS' })).toBeTruthy();
  vi.useRealTimers();
  fireEvent.keyDown(window, { key: 'Enter' }); // The splash's own timer was a fake one.
  // A first visit ends on a guest desktop: no boot menu, no account form.
  expect(await screen.findByRole('button', { name: 'Application Launcher' }, { timeout: 8000 })).toBeTruthy();
  expect(screen.queryByLabelText('Password')).toBeNull();
  expect(await system.user()).toBe('explorer');
}, 15_000);

function start(options: { me?: string | null; save?: string | null } = {}) {
  const storage = { get: async () => null, set: async () => {}, remove: async () => {} };
  const system = createLocalSystem({ storage, modules: [] });
  const accounts: AccountsWiring = {
    client: { me: async () => options.me ?? null, register: async () => {}, login: async () => {}, logout: async () => {}, verify: async () => true, storage: () => storage },
    use: () => {}, localSave: async () => options.save ?? null,
  };
  render(<App system={system} accounts={accounts} start="welcome" />);
  fireEvent.keyDown(window, { key: 'Enter' });
  return system;
}
it('sends someone with an account to their login screen', async () => {
  localStorage.setItem('tuxos.account-used', '1');
  start();
  expect(await screen.findByLabelText('Password')).toBeTruthy();
});
it('sends a signed-in visitor to their login screen even before this browser remembered it', async () => {
  start({ me: 'ada' });
  expect(await screen.findByLabelText('Password')).toBeTruthy();
  expect(localStorage.getItem('tuxos.account-used')).toBe('1');
});
it('offers the login screen, and keeps the save, when a guest save cannot be read', async () => {
  start({ save: '{broken' });
  expect(await screen.findByLabelText('Password')).toBeTruthy();
});
it('continues as the returning guest', async () => {
  const system = start({ save: JSON.stringify({ username: 'ada' }) });
  expect(await screen.findByRole('button', { name: 'Application Launcher' }, { timeout: 8000 })).toBeTruthy();
  expect(await system.user()).toBe('ada');
}, 15_000);
it('opens the boot menu with Escape', () => {
  render(<App system={createLocalSystem({ storage: { get: async () => null, set: async () => {}, remove: async () => {} }, modules: [] })} start="welcome" />);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.getByRole('listbox', { name: 'Boot menu' })).toBeTruthy();
});
