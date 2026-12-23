import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Grub } from './Grub';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const key = (name: string) => fireEvent.keyDown(window, { key: name, code: name === ' ' ? 'Space' : name });
const openRecovery = () => {
  fireEvent.click(screen.getByRole('option', { name: /Advanced options/ }));
  fireEvent.click(screen.getByRole('option', { name: /recovery mode/ }));
};

it('opens the diagnostic console and firmware message, preserving the selected entry on return', () => {
  const onBoot = vi.fn(), onMemoryTest = vi.fn();
  render(<Grub onBoot={onBoot} onMemoryTest={onMemoryTest} />);
  expect(screen.queryByRole('button', { name: 'Run selected entry' })).toBeNull();
  fireEvent.click(screen.getByRole('option', { name: /Memory test/ }));
  expect(onMemoryTest).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('main', { name: 'Memory test' }).className).toContain('memtest');
  expect(screen.getByText(/No physical memory is tested/)).toBeTruthy();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
  key('Escape');
  expect(screen.getByRole('listbox')).toBe(document.activeElement);
  expect(screen.getByRole('option', { name: /Memory test/ }).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(screen.getByRole('option', { name: /UEFI/ }));
  expect(screen.getByText(/error: firmware setup is unavailable/)).toBeTruthy();
  key('Escape');
  expect(screen.getByRole('option', { name: /UEFI/ }).getAttribute('aria-selected')).toBe('true');
  expect(onBoot).not.toHaveBeenCalled();
});

it('navigates recovery options and returns from task output without booting', () => {
  const onBoot = vi.fn(); render(<Grub onBoot={onBoot} />); openRecovery();
  expect(screen.getByRole('heading', { name: /Recovery Menu/ })).toBeTruthy();
  expect(screen.getAllByRole('option')).toHaveLength(8);
  key('ArrowDown'); key('Enter');
  expect(screen.getByText(/No package cache is changed/)).toBeTruthy();
  key('Escape');
  expect(screen.getByRole('option', { name: /clean/ }).getAttribute('aria-selected')).toBe('true');
  key('Escape');
  expect(screen.getByRole('option', { name: /recovery mode/ }).getAttribute('aria-selected')).toBe('true');
  key('Enter'); key('Enter');
  expect(onBoot).toHaveBeenCalledExactlyOnceWith('recovery');
});

it('opens the recovery shell and accepts exit without changing system data', () => {
  render(<Grub onBoot={vi.fn()} />); openRecovery();
  key('End'); key('ArrowUp'); key('Enter');
  const input = screen.getByRole('textbox', { name: 'Recovery command' });
  fireEvent.change(input, { target: { value: 'rm -rf /' } }); fireEvent.submit(input.closest('form')!);
  expect(screen.getByText(/rm: unavailable/)).toBeTruthy();
  fireEvent.change(input, { target: { value: 'exit' } }); fireEvent.submit(input.closest('form')!);
  expect(screen.getByRole('listbox', { name: 'Recovery options' })).toBe(document.activeElement);
});

it('pauses, completes, repeats and restarts a memory pass without restarting the boot countdown', async () => {
  vi.useFakeTimers(); const onBoot = vi.fn(); render(<Grub onBoot={onBoot} />);
  fireEvent.click(screen.getByRole('option', { name: /Memory test/ }));
  key(' '); await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
  key(' ');
  for (let i = 0; i < 100; i++) await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
  expect(screen.getByRole('status').textContent).toContain('Pass complete');
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  key('F2'); expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
  key('Escape'); await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
  expect(screen.getByRole('listbox')).toBeTruthy(); expect(onBoot).not.toHaveBeenCalled();
});

it('navigates menu boundaries and restores the parent submenu selection', async () => {
  vi.useFakeTimers(); const onBoot = vi.fn(); render(<Grub onBoot={onBoot} />);
  key('ArrowUp'); expect(screen.getAllByRole('option')[0]!.getAttribute('aria-selected')).toBe('true');
  key('End'); key('ArrowDown'); expect(screen.getByRole('option', { name: /UEFI/ }).getAttribute('aria-selected')).toBe('true');
  key('Home'); key('ArrowDown'); key('Enter');
  expect(screen.getAllByRole('option')).toHaveLength(2);
  key('Escape'); expect(screen.getByRole('option', { name: /Advanced/ }).getAttribute('aria-selected')).toBe('true');
  await act(async () => { await vi.advanceTimersByTimeAsync(10_000); }); expect(onBoot).not.toHaveBeenCalled();
  key('Home'); key('Enter'); expect(onBoot).toHaveBeenCalledExactlyOnceWith('normal');
});

it('opens the entry editor with e, discards edits with Escape and boots with F10', () => {
  const onBoot = vi.fn(); render(<Grub onBoot={onBoot} />);
  key('e'); const editor = screen.getByRole('textbox', { name: 'Boot entry' }) as HTMLTextAreaElement;
  expect(editor.value).toContain('vmlinuz-6.10.0-tuxos');
  fireEvent.change(editor, { target: { value: 'changed preview' } }); key('Escape'); key('e');
  expect((screen.getByRole('textbox', { name: 'Boot entry' }) as HTMLTextAreaElement).value).not.toContain('changed preview');
  key('F10'); expect(onBoot).toHaveBeenCalledExactlyOnceWith('normal');
});

it('opens the GRUB command line and returns to the same selection', () => {
  render(<Grub onBoot={vi.fn()} />); key('ArrowDown'); key('c');
  const input = screen.getByRole('textbox', { name: 'GRUB command' });
  fireEvent.change(input, { target: { value: 'help' } }); fireEvent.submit(input.closest('form')!);
  expect(screen.getByText(/Available in this simulation:/)).toBeTruthy();
  key('Escape'); expect(screen.getByRole('option', { name: /Advanced/ }).getAttribute('aria-selected')).toBe('true');
});

it('automatically boots an untouched menu', async () => {
  vi.useFakeTimers(); const onBoot = vi.fn(); render(<Grub onBoot={onBoot} />);
  for (let i = 0; i < 5; i++) await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(onBoot).toHaveBeenCalledExactlyOnceWith('normal');
});

it('shows a completed, paused memory pass for reduced motion', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true })); render(<Grub onBoot={vi.fn()} />);
  fireEvent.click(screen.getByRole('option', { name: /Memory test/ }));
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
  expect(screen.getByRole('button', { name: /Continue/ }).getAttribute('aria-pressed')).toBe('true');
  key('Escape'); expect(screen.getByRole('listbox')).toBe(document.activeElement);
});
