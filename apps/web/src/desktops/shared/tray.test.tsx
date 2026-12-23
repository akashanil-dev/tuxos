import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { getVolume } from '@tuxos/appearance/sound';
import { ClockButton, monthDays, StatusButton } from './Tray';
afterEach(cleanup);
it('lays out months from Monday, including leap years', () => {
  expect(monthDays(2026, 11).slice(0, 2)).toEqual([null, 1]); // 1 December 2026 is a Tuesday.
  expect(monthDays(2028, 1).filter(Boolean)).toHaveLength(29);
});
it('opens a calendar, changes month and closes with Escape', () => {
  render(<ClockButton>12:00</ClockButton>);
  fireEvent.click(screen.getByRole('button', { name: 'Calendar' }));
  expect(document.querySelector('[aria-current="date"]')?.textContent).toBe(String(new Date().getDate()));
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
  expect(document.querySelector('[aria-current="date"]')).toBeNull();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('really changes the volume, and unmuting restores it', () => {
  const open = vi.fn();
  render(<StatusButton open={open} />);
  fireEvent.click(screen.getByRole('button', { name: 'Volume, network and battery' }));
  fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '40' } });
  expect(getVolume()).toBe(0.4);
  fireEvent.click(screen.getByRole('button', { name: 'Mute' })); expect(getVolume()).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Unmute' })); expect(getVolume()).toBe(0.4);
  fireEvent.click(screen.getByRole('button', { name: 'Settings…' }));
  expect(open).toHaveBeenCalledWith('settings');
});
