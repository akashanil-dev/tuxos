import { afterEach, expect, it } from 'vitest';
import { readScreen } from './read-screen';

afterEach(() => { document.body.innerHTML = ''; });

it('reads visible errors by window, and only the latest command of Linux Lab', () => {
  const row = (text: string) => `<div role="listitem">${text}</div>`;
  document.body.innerHTML = `<p role="alert">Account down</p><section class="tutor-panel"><p role="alert">Mine</p></section>
    <section class="app-window"><p role="alert">Other app</p></section>
    <section class="app-window focused"><div class="linux-lab"><div class="xterm-accessibility-tree">${
      row('tux@lab:~$ sudo apt install x') + row('E: Unable to locate package x') + row('tux@lab:~$ cat y') + row('cat: y: No such file or directory') + row('tux@lab:~$ ')}</div></div></section>`;
  const { focused, others } = readScreen();
  expect(focused).toContain('No such file');
  expect(focused).not.toContain('Unable to locate');
  expect(others).toBe('Other app\nAccount down');
});
