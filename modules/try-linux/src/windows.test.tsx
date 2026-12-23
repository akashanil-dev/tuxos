import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { SystemClient } from '@tuxos/system';
import { checkMachine, findPrograms } from './windows-data';
import FromWindows from './windows-view';
afterEach(cleanup);
it('answers for the programs people ask about first', () => {
  for (const query of ['photoshop', 'adobe', 'word', 'office', 'steam', 'chrome', 'zoom', 'spotify']) expect(findPrograms(query).length, query).toBeGreaterThan(0);
  expect(findPrograms('photoshop')[0]!.verdict).toBe('alternative');
});
it('says when it cannot tell instead of promising the computer will work', () => {
  expect(checkMachine({}).filter(check => check.state === 'unknown').map(check => check.title)).toEqual(['Processor', 'Memory', 'Graphics', 'Things a web page cannot see']);
  expect(checkMachine({ graphics: 'NVIDIA GeForce RTX 4060', memory: 8, cores: 12 }).find(check => check.title === 'Graphics')!.state).toBe('look');
  expect(checkMachine({ platform: 'Macintosh' })[0]!.state).toBe('look');
});
it('searches programs and opens the app that shows the replacement', () => {
  const openApp = vi.fn(async () => ({ ok: true as const, value: 'window-1' }));
  render(<FromWindows system={{ openApp } as unknown as SystemClient} windowId="w" />);
  fireEvent.change(screen.getByLabelText('Search for a program'), { target: { value: 'excel' } });
  expect(screen.queryByText('Steam')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Try it here' }));
  expect(openApp).toHaveBeenCalledWith('office');
  fireEvent.click(screen.getByRole('button', { name: 'My games' }));
  expect(screen.getByText('Valorant, League of Legends').parentElement!.textContent).toContain('Does not work');
});
