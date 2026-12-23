import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { SystemClient, AppViewProps } from '@tuxos/system';
import { WindowFrame } from './WindowFrame';
vi.mock('../views', () => ({ getLazyView: () => ({ active }: AppViewProps) => <button>Game {active ? 'active' : 'paused'}</button> }));
afterEach(cleanup);
it('focuses an app for keyboard/accessibility interaction and suspends background content', () => {
  const dispatch = vi.fn(async () => ({ ok: true, value: undefined }));
  const props = {
    system: { dispatch } as unknown as SystemClient,
    window: { id: 'window-1', appId: 'game', title: 'Game', x: 20, y: 40, width: 600, height: 400, z: 1, minimized: false, maximized: false },
    focused: false, insets: { top: 30, bottom: 30 }, decoration: 'breeze' as const, onClose: vi.fn(), setCloseGuard: vi.fn(),
  };
  const view = render(<WindowFrame {...props} />);
  fireEvent.focus(screen.getByRole('button', { name: 'Game paused' }));
  expect(dispatch).toHaveBeenCalledWith('session.focus', { id: 'window-1' });
  dispatch.mockClear(); fireEvent.click(screen.getByRole('button', { name: 'Game paused' }));
  expect(dispatch).toHaveBeenCalledWith('session.focus', { id: 'window-1' });
  view.rerender(<WindowFrame {...props} focused />);
  expect(screen.getByRole('button', { name: 'Game active' })).toBeTruthy();
  view.rerender(<WindowFrame {...props} focused offWorkspace />);
  expect(screen.getByRole('button', { name: 'Game paused', hidden: true })).toBeTruthy();
});

it('centres a new floating window in the usable screen and persists its position once', () => {
  const dispatch = vi.fn(async () => ({ ok: true, value: undefined }));
  render(<WindowFrame system={{ dispatch } as unknown as SystemClient}
    window={{ id:'window-new', appId:'game', title:'New game', x:48, y:40, width:600, height:400, z:1, minimized:false, maximized:false, centerOnLaunch:true }}
    focused insets={{ top:30, bottom:50 }} decoration="breeze" onClose={() => {}} setCloseGuard={() => {}} />);
  const frame = screen.getByRole('region', { name:'New game' });
  expect(frame.style.left).toBe(`${(innerWidth - 600) / 2}px`);
  expect(frame.style.top).toBe(`${30 + (innerHeight - 80 - 400) / 2}px`);
  expect(dispatch).toHaveBeenCalledWith('session.move', { id:'window-new', x:(innerWidth - 600) / 2, y:30 + (innerHeight - 80 - 400) / 2 });
});

it('snaps with the keyboard, returns to its own size, and minimises like Windows', () => {
  const dispatch = vi.fn(async (_type: string, _payload: unknown) => ({ ok: true, value: undefined }));
  const props = { system: { dispatch } as unknown as SystemClient, focused: true, insets: { top: 0, bottom: 44 }, decoration: 'breeze' as const, onClose: vi.fn(), setCloseGuard: vi.fn() };
  const window = { id: 'w', appId: 'game', title: 'Game', x: 80, y: 60, width: 400, height: 300, z: 1, minimized: false, maximized: false };
  const view = render(<WindowFrame {...props} window={window} />);
  const half = innerWidth / 2, full = innerHeight - 44;
  fireEvent.keyDown(document.body, { key: 'ArrowRight', ctrlKey: true, altKey: true });
  expect(dispatch).toHaveBeenLastCalledWith('session.move', { id: 'w', x: half, y: 0, width: half, height: full });
  view.rerender(<WindowFrame {...props} window={{ ...window, x: half, y: 0, width: half, height: full }} />);
  fireEvent.keyDown(document.body, { key: 'ArrowDown', metaKey: true });
  expect(dispatch.mock.lastCall![1]).toMatchObject({ width: 400, height: 300 });
  fireEvent.keyDown(document.body, { key: 'ArrowDown', metaKey: true });
  expect(dispatch).toHaveBeenLastCalledWith('session.minimize', { id: 'w' });
  dispatch.mockClear();
  view.rerender(<WindowFrame {...props} window={window} focused={false} />);
  fireEvent.keyDown(document.body, { key: 'ArrowLeft', metaKey: true });
  expect(dispatch).not.toHaveBeenCalled();
});
