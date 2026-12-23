// htop, btop, bashtop and bpytop. The programs in the list are the practice computer's own; how busy they
// look is made up, since a web page can't measure that.
import { fit, fullScreen, paint, random, width, type Tool } from './shared';
import type { CommandContext } from '@tuxos/shell';

interface Process { pid: number; user: string; command: string; cpu: number; memory: number; since: number }
const TOTAL = 8192;

class Machine {
  processes: Process[] = [];
  cores = [12, 8, 15, 6];
  history: number[] = [];
  down = 0;
  up = 0;
  used = 0;
  private readonly started = Date.now();
  constructor(private readonly ctx: CommandContext, private readonly name: string) { for (let step = 0; step < 100; step++) this.wander(); }

  private async command(name: string, args: string[]): Promise<{ code: number; text: string }> {
    const found = this.ctx.shell.commands().find(command => command.name === name);
    let text = '';
    if (!found) return { code: 1, text: `${name} is not available here` };
    // Waits: the first use of a module's command loads the module.
    const code = await found.run({ ...this.ctx, args, stdin: '', stdout: part => { text += part; }, stderr: part => { text += part; } });
    return { code, text };
  }
  private wander(): void {
    this.cores = this.cores.map(value => Math.max(1, Math.min(96, value + random(13) - 6 + (value > 45 ? -4 : random(30) === 0 ? 35 : 0))));
    this.history = [...this.history.slice(-399), this.load];
    this.down = Math.max(0, Math.round(this.down * 0.7 + random(90))); this.up = Math.max(0, Math.round(this.up * 0.7 + random(20)));
  }
  get load() { return this.cores.reduce((sum, value) => sum + value, 0) / this.cores.length; }
  get seconds() { return Math.floor((Date.now() - this.started) / 1000) + 4530; }
  async refresh(): Promise<void> {
    this.wander();
    const user = this.ctx.user, listed = await this.command('ps', ['aux']);
    const rows = listed.code ? [] : listed.text.replace(/\x1b\[[0-9;]*m/g, '').split('\n').slice(1).flatMap(line => { const match = /^(\S+) +(\d+) +(.+)$/.exec(line.trim()); return match ? [{ user: match[1]!, pid: Number(match[2]), command: match[3]! }] : []; });
    rows.push({ user, pid: 1100, command: 'desktop-session' }, ...this.ctx.kernel.getState().session.windows.map((window, at) => ({ user, pid: 1200 + at, command: window.title ? `${window.appId} (${window.title})` : window.appId })), { user, pid: 1999, command: this.name });
    const old = new Map(this.processes.map(process => [`${process.pid} ${process.command}`, process]));
    this.processes = rows.map(row => {
      const before = old.get(`${row.pid} ${row.command}`), busy = row.pid >= 1100 ? 6 : 2;
      return { ...row, memory: before?.memory ?? 12 + (row.command.length * 37 + row.pid * 13) % (row.pid >= 1100 ? 260 : 60), since: before?.since ?? Math.max(1, this.seconds - row.pid), cpu: Math.max(0, Math.round(((before?.cpu ?? 1) * 0.6 + Math.random() * busy * 0.6) * 10) / 10) };
    });
    this.used = 900 + this.processes.reduce((sum, process) => sum + process.memory, 0);
  }
  /** What `kill` answers; the windows and the monitor itself are closed the usual way instead. */
  async kill(process: Process): Promise<string> {
    if (process.pid >= 1100) return 'That one is part of the desktop: close its window instead.';
    const { code, text } = await this.command('kill', [String(process.pid)]);
    return code ? text.replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n')[0]! : `Ended ${process.command}.`;
  }
}
const two = (value: number) => String(value).padStart(2, '0');
const clock = (seconds: number) => `${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
type Sort = 'cpu' | 'memory' | 'pid' | 'command';

/** The part every monitor shares: choosing, sorting, searching and ending processes. */
async function watch(ctx: CommandContext, name: string, render: (view: { machine: Machine; rows: Process[]; at: number; sort: Sort; filter: string; note: string; columns: number; lines: number; help: boolean }) => string[]): Promise<number> {
  return fullScreen(ctx, name, async (tty, draw) => {
    const machine = new Machine(ctx, name);
    await machine.refresh();
    let chosen: number | undefined, sort: Sort = 'cpu', filter = '', typing = false, note = '', ask: Process | undefined, help = false, due = Date.now() + 1500;
    while (!ctx.signal?.aborted) {
      const compare: Record<Sort, (a: Process, b: Process) => number> = { cpu: (a, b) => b.cpu - a.cpu, memory: (a, b) => b.memory - a.memory, pid: (a, b) => a.pid - b.pid, command: (a, b) => a.command.localeCompare(b.command) };
      const rows = machine.processes.filter(process => process.command.toLowerCase().includes(filter.toLowerCase())).sort((a, b) => compare[sort](a, b) || a.pid - b.pid);
      const at = Math.max(0, rows.findIndex(process => process.pid === chosen));
      draw(render({ machine, rows, at, sort, filter: typing ? `${filter}_` : filter, help, note: ask ? `End ${ask.command} (${ask.pid})?  y: yes · n: no` : note, columns: tty.columns, lines: tty.rows }));
      const key = await tty.readKey(Math.max(1, due - Date.now()));
      if (Date.now() >= due) { await machine.refresh(); due = Date.now() + 1500; }
      if (key === null) continue;
      note = '';
      if (help) { help = false; continue; }
      if (ask) { if (key === 'y' || key === 'enter') { note = await machine.kill(ask); await machine.refresh(); } ask = undefined; continue; }
      if (typing) {
        if (key === 'enter') typing = false; else if (key === 'esc') { typing = false; filter = ''; } else if (key === 'backspace') filter = filter.slice(0, -1); else if ([...key].length === 1 && key >= ' ') filter += key;
        continue;
      }
      const move = (by: number) => { chosen = rows[Math.max(0, Math.min(rows.length - 1, at + by))]?.pid; };
      if (key === 'q' || key === 'f10' || key === 'esc') return;
      if (key === 'up') move(-1); else if (key === 'down' || key === 'j') move(1); else if (key === 'pageup') move(-10); else if (key === 'pagedown') move(10); else if (key === 'home') move(-1e6); else if (key === 'end') move(1e6);
      else if (key === 'k' || key === 'f9') ask = rows[at];
      else if (key === '/' || key === 'f3' || key === 'f4' || key === 'f') { typing = true; filter = ''; }
      else if (key === 'P') sort = 'cpu'; else if (key === 'M') sort = 'memory'; else if (key === 'N') sort = 'pid';
      else if (key === '>' || key === 'f6' || key === 'right' || key === 's') sort = ({ cpu: 'memory', memory: 'pid', pid: 'command', command: 'cpu' } as const)[sort];
      else if (key === 'left') sort = ({ cpu: 'command', memory: 'cpu', pid: 'memory', command: 'pid' } as const)[sort];
      else if (key === 'h' || key === '?' || key === 'f1') help = true;
    }
  });
}
const HELP = ['', '  ↑ ↓            choose a program', '  k or F9        end the chosen program (asks first)', '  / or F4        show only programs with a word in their name', '  > or F6        sort by the next column', '  q or F10       quit', '', '  The list shows what runs on this practice computer. The load figures are simulated:', '  a web page cannot measure a real processor.', '', '  Press any key to go back.'];
const windowed = (rows: Process[], at: number, space: number) => { const top = Math.max(0, Math.min(at - Math.floor(space / 2), rows.length - space)); return rows.slice(top, top + space).map(process => ({ process, chosen: process === rows[at] })); };

export const htop: Tool = ctx => watch(ctx, 'htop', ({ machine, rows, at, sort, filter, note, columns, lines, help }) => {
  if (help) return [paint('1;36', 'htop (TuxOS practice version)'), ...HELP];
  const meters = Math.max(10, Math.floor(columns / 2) - 6);
  const meter = (label: string, part: number, text: string, colours: [number, number]) => {
    const bars = Math.max(0, Math.min(meters, Math.round(part * meters))), body = `${'|'.repeat(bars)}`.padEnd(meters).slice(0, meters - text.length) + text;
    const cut = Math.ceil(bars * 0.7);
    return `${paint(36, label.padStart(3))}\x1b[1m[\x1b[0m${paint(colours[0], body.slice(0, cut))}${paint(colours[1], body.slice(cut, bars))}${paint(90, body.slice(bars))}\x1b[1m]\x1b[0m`;
  };
  const load = (machine.load / 25).toFixed(2);
  const right = [`${paint(36, 'Tasks:')} ${paint('1;32', String(machine.processes.length))}; 1 running`, `${paint(36, 'Load average:')} ${paint(1, load)} 0.41 0.35`, `${paint(36, 'Uptime:')} ${paint(1, clock(machine.seconds))}`, paint(90, 'Simulated load')];
  const top = [...machine.cores.map((value, core) => meter(String(core), value / 100, `${value.toFixed(1)}%`, [32, 31])), meter('Mem', machine.used / TOTAL, `${(machine.used / 1024).toFixed(2)}G/8.00G`, [32, 33]), meter('Swp', 0, '0K/2.00G', [31, 31])];
  const half = Math.floor(columns / 2);
  const header = (text: string, key: Sort) => (sort === key ? `\x1b[38;5;16;46m${text}\x1b[38;5;16;42m` : text);
  const space = Math.max(1, lines - top.length - 3);
  const list = windowed(rows, at, space).map(({ process, chosen }) => {
    const text = fit(`${String(process.pid).padStart(5)} ${process.user.slice(0, 9).padEnd(9)} ${String(process.memory * 1024).padStart(7)} S ${process.cpu.toFixed(1).padStart(5)} ${(process.memory / TOTAL * 100).toFixed(1).padStart(5)} ${clock(process.since)} ${process.command}`, columns);
    return chosen ? `\x1b[38;5;16;46m${text}` : text;
  });
  const keys = [['F1', 'Help'], ['F4', 'Filter'], ['F6', 'SortBy'], ['F9', 'Kill'], ['F10', 'Quit (or q)']].map(([key, label]) => `${key}\x1b[38;5;16;46m${label} \x1b[0m`).join('');
  return [...top.map((line, index) => `${line}${' '.repeat(Math.max(1, half - width(line)))}${right[index] ?? ''}`), '',
    `\x1b[38;5;16;42m${fit(`${header('  PID', 'pid')} USER          RES S  ${header('CPU%', 'cpu')}  ${header('MEM%', 'memory')}    TIME+ ${header('Command', 'command')}`, columns)}`,
    ...list, ...Array<string>(Math.max(0, space - list.length)).fill(''), note ? paint('1;33', note) : filter ? `Filter: ${filter}` : keys];
});

const GREEN_TO_RED = [46, 82, 118, 154, 190, 226, 220, 214, 208, 202, 196];
const heat = (part: number) => `38;5;${GREEN_TO_RED[Math.max(0, Math.min(10, Math.round(part * 10)))]}`;
function box(title: string, lines: string[], wide: number, high: number, colour: string): string[] {
  const inside = wide - 2;
  return [`${paint(colour, `╭─┐`)}${paint(1, title)}${paint(colour, `┌${'─'.repeat(Math.max(0, wide - title.length - 5))}╮`)}`,
    ...Array.from({ length: high - 2 }, (_, at) => `${paint(colour, '│')}${fit(lines[at] ?? '', inside)}\x1b[0m${paint(colour, '│')}`), paint(colour, `╰${'─'.repeat(inside)}╯`)];
}
/** A graph drawn with braille dots, two readings wide and four dots tall per character. */
function graph(values: number[], wide: number, high: number): string[] {
  const shown = values.slice(-wide * 2), padded = [...Array<number>(Math.max(0, wide * 2 - shown.length)).fill(0), ...shown];
  const dots = [[0x40, 0x04, 0x02, 0x01], [0x80, 0x20, 0x10, 0x08]];
  return Array.from({ length: high }, (_, row) => paint(heat((high - row) / high), Array.from({ length: wide }, (_, column) => {
    let code = 0x2800;
    for (const side of [0, 1]) for (let dot = 0; dot < 4; dot++) if (padded[column * 2 + side]! / 100 * high * 4 > (high - 1 - row) * 4 + dot) code |= dots[side]![dot]!;
    return String.fromCharCode(code);
  }).join('')));
}
const bar = (part: number, wide: number) => Array.from({ length: wide }, (_, at) => (at < Math.round(part * wide) ? paint(heat(at / wide), '■') : paint(90, '■'))).join('');

const top = (name: string): Tool => ctx => watch(ctx, name, ({ machine, rows, at, sort, filter, note, columns, lines, help }) => {
  if (help) return [paint('1;36', `${name} (TuxOS practice version)`), ...HELP];
  if (columns < 50 || lines < 16) return [`${name} needs a bigger window (at least 50 by 16).`, 'Make it larger, or press q to quit.'];
  const high = Math.max(7, Math.min(12, Math.floor(lines * 0.36))), cores = 26, wide = columns - cores - 2;
  const drawn = graph(machine.history, wide - 1, high - 2);
  const side = [`${paint(1, 'CPU')} ${bar(machine.load / 100, 13)} ${`${Math.round(machine.load)}%`.padStart(4)}`, ...machine.cores.map((value, core) => `${paint(1, `C${core} `)} ${bar(value / 100, 13)} ${`${value}%`.padStart(4)}`), `up ${clock(machine.seconds)}`];
  const cpu = box(`cpu ─ ${name} ─ simulated load`, Array.from({ length: high - 2 }, (_, row) => `${drawn[row]} ${side[row] ?? ''}`), columns, high, '32');
  const below = lines - high - 1, left = Math.max(24, Math.min(38, Math.floor(columns * 0.36))), right = columns - left;
  const memoryHigh = Math.max(5, below - 5), size = (value: number) => `${(value / 1024).toFixed(2)} GiB`;
  const line = (label: string, value: number) => `${label.padEnd(10)}${size(value).padStart(left - 14)}`;
  const memory = box('mem', [line('Total', TOTAL), line('Used', machine.used), bar(machine.used / TOTAL, left - 4), line('Available', TOTAL - machine.used), bar(1 - machine.used / TOTAL, left - 4), line('Cached', 1430), bar(1430 / TOTAL, left - 4)], left, memoryHigh, '33');
  const net = box('net', [`▼ ${machine.down} KiB/s`, `▲ ${machine.up} KiB/s`], left, below - memoryHigh, '35');
  const shown = windowed(rows, at, below - 3), command = right - 34;
  const table = box(`proc ─ ${sort} ${filter ? `─ ${filter} ` : ''}`.trimEnd(), [paint(1, `${'Pid'.padStart(6)} ${'Program'.padEnd(command)} ${'User'.padEnd(9)} ${'MemB'.padStart(5)} ${'Cpu%'.padStart(5)}`),
    ...shown.map(({ process, chosen }) => { const text = `${String(process.pid).padStart(6)} ${fit(process.command, command)} ${fit(process.user, 9)} ${`${process.memory}M`.padStart(5)} ${process.cpu.toFixed(1).padStart(5)}`; return chosen ? `\x1b[1;48;5;52m${fit(text, right - 2)}` : text; })], right, below, '31');
  const both = [...memory, ...net];
  return [...cpu, ...table.map((row, index) => (both[index] ?? ' '.repeat(left)) + row), note ? paint('1;33', note) : paint(90, '↑ ↓ select   k end   f filter   ← → sort   h help   q quit')];
});
export const btop = top('btop');
export const bashtop = top('bashtop');
export const bpytop = top('bpytop');
