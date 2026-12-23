import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createLocalSystem, type SystemClient } from '@tuxos/system';
import { destination } from './address';
import Browser from './browser';
import Calculator from './calculator';
import { cellText, evaluate, fromCsv, toCsv } from './formula';
import Office from './office';
import { cleanHtml } from './rich-text';
import { notesOf, TUNES } from './tunes';

let system: SystemClient;
beforeEach(async () => {
  const data = new Map<string, string>();
  system = createLocalSystem({ modules: [], storage: { get: async key => data.get(key) ?? null, set: async (key, value) => { data.set(key, value); }, remove: async key => { data.delete(key); } } });
  await system.boot('ada');
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('formulas', () => {
  it.each([['2+3*4', 14], ['(2+3)*4', 20], ['2^3^2', 512], ['-2^2', -4], ['50%*80', 40], ['10÷4−1', 1.5], ['1-2-3', -4]])('%s = %d', (sum, value) => expect(evaluate(sum as string)).toBe(value));
  it('refuses anything that is not arithmetic', () => {
    for (const bad of ['', '2+', '1/0', 'alert(1)', 'A1', '2 3x']) expect(() => evaluate(bad)).toThrow();
  });
  it('follows cells and stops at loops', () => {
    const cells = [['2', '=A1*3'], ['4', '=SUM(A1:B1)'], ['=A3', '=1/0']];
    const read = (column: number, row: number) => cells[row]?.[column] ?? '';
    expect(cellText(read, 1, 1)).toBe('8');
    expect(cellText(read, 0, 2)).toBe('#LOOP');
    expect(cellText(read, 1, 2)).toBe('#ERROR');
  });
  it('round-trips CSV with commas, quotes and line breaks', () => {
    const rows = [['a,b', 'say "hi"'], ['two\nlines', '']];
    expect(fromCsv(toCsv(rows))).toEqual(rows);
  });
});

it('calculates from the keypad and continues from the result', () => {
  render(<Calculator system={system} windowId="w" />);
  for (const key of ['7', 'Multiply', '6', 'Equals']) fireEvent.click(screen.getByRole('button', { name: key }));
  const field = screen.getByLabelText('Calculation') as HTMLInputElement;
  expect(field.value).toBe('42');
  for (const key of ['Add', '8', 'Equals']) fireEvent.click(screen.getByRole('button', { name: key }));
  expect(field.value).toBe('50');
  fireEvent.click(screen.getByRole('button', { name: '3' }));
  expect(field.value).toBe('3');
});

it('shows pages only from sites that allow it, and never runs a typed script', () => {
  expect(destination('en.wikipedia.org/wiki/Tux').kind).toBe('page');
  expect(destination('https://www.google.com').kind).toBe('external');
  expect(destination('https://wikipedia.org.evil.example/').kind).toBe('external');
  for (const typed of ['javascript:alert(1)', 'linux mint']) expect(destination(typed)).toMatchObject({ kind: 'page', url: expect.stringMatching(/^https:\/\/en\.m\.wikipedia\.org\/w\/index\.php\?search=/) });
});
it('explains why a big site opens in its own tab', () => {
  render(<Browser system={system} windowId="w" />);
  fireEvent.change(screen.getByLabelText('Address or search'), { target: { value: 'youtube.com' } });
  fireEvent.submit(screen.getByLabelText('Address or search').closest('form')!);
  expect(screen.getByRole('link', { name: /Open youtube\.com/ }).getAttribute('href')).toBe('https://youtube.com/');
});

it('keeps formatting but no scripts, attributes or links in documents', () => {
  expect(cleanHtml('<h1 onclick="x()">Hi</h1><script>bad()</script><p><b>ok</b> <a href="javascript:x">link</a><img src=x onerror=bad()></p>')).toBe('<h1>Hi</h1><p><b>ok</b> link</p>');
});
it('saves a spreadsheet as a real file in Documents and opens it again', async () => {
  const view = render(<Office system={system} windowId="w" />);
  await vi.waitFor(async () => expect((await system.dispatch('fs.list', { path: '/home/ada/Documents' })).ok).toBe(true));
  fireEvent.click(screen.getByRole('button', { name: /Spreadsheet/ }));
  expect(screen.getByText('480')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await screen.findByText('Saved to /home/ada/Documents/Trip budget.csv');
  view.unmount();
  render(<Office system={system} windowId="w2" args={{ path: '/home/ada/Documents/Trip budget.csv' }} />);
  expect(await screen.findByText('480')).toBeTruthy();
});

it('has tunes whose melody and bass end together', () => {
  for (const tune of TUNES) {
    const melody = notesOf(tune.melody, tune.bpm);
    expect(notesOf(tune.bass, tune.bpm).seconds).toBeCloseTo(melody.seconds, 5);
    expect(melody.notes.every(note => note.hertz > 60 && note.hertz < 2000)).toBe(true);
  }
});
