import type { CommandContext, Tty } from '@tuxos/shell';
import { expect, it, vi } from 'vitest';
import { btop, htop } from './tools/monitors';

it.each([['htop', htop], ['btop', btop]] as const)('%s waits for the process list and asks before ending a process', async (_, run) => {
  const keys = ['/', 'w', 'o', 'r', 'k', 'enter', 'k', 'n', 'k', 'y', 'q'], kill = vi.fn(async (_ctx: { args: string[] }) => 0);
  let drawn = '';
  const tty: Tty = { columns: 100, rows: 30, write: text => { drawn += text; }, readKey: async () => { if (keys[0] === 'n') expect(kill).not.toHaveBeenCalled(); return keys.shift() ?? null; } };
  const ps = async (ctx: { stdout(text: string): void }) => { await Promise.resolve(); ctx.stdout('USER PID COMMAND\nroot 1 systemd\nada 420 report-worker\n'); return 0; };
  const code = await run({
    args: [], stdin: '', user: 'ada', tty, stdoutIsTerminal: true, stdout: () => {}, stderr: () => {},
    shell: { commands: () => [{ name: 'ps', run: ps }, { name: 'kill', run: kill }] },
    kernel: { getState: () => ({ session: { windows: [{ appId: 'files', title: 'Files' }] } }) },
  } as unknown as CommandContext);
  expect(code).toBe(0);
  const text = drawn.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
  expect(text).toContain('systemd');
  expect(text).toContain('files (Files)');
  expect(text).toMatch(/simulated load/i);
  expect(text).toContain('End report-worker (420)?');
  expect(kill).toHaveBeenCalledTimes(1);
  expect(kill.mock.calls[0]![0].args).toEqual(['420']);
});
