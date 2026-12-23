// figlet, toilet, boxes, nyancat and cbonsai.
import { banner, futureFont, standardFont } from './font';
import { fullScreen, paint, painter, random, width, type Tool } from './shared';

const HUES = [196, 208, 226, 118, 51, 39, 99, 201];
const rainbow = (line: string, row: number) => [...line].map((char, at) => (char === ' ' ? char : paint(`38;5;${HUES[Math.floor((at + row) / 3) % HUES.length]}`, char))).join('');

export const figlet: Tool = ctx => {
  const words: string[] = [];
  let columns = Math.min(ctx.terminal?.columns ?? 80, 200), align = 'l', font = standardFont(), squeeze = true;
  for (let at = 0; at < ctx.args.length; at++) {
    const arg = ctx.args[at]!;
    if (['-c', '-l', '-r'].includes(arg)) align = arg[1]!;
    else if (arg === '-W') squeeze = false;
    else if (arg === '-t' || arg === '-k') continue;
    else if (arg === '-w') columns = Math.max(10, Number(ctx.args[++at]) || 80);
    else if (arg === '-f') {
      const name = ctx.args[++at] ?? '';
      if (name !== 'standard' && name !== 'future') { ctx.stderr(`figlet: ${name}: Unable to open font file (this one has standard and future)\n`); return 1; }
      if (name === 'future') { font = futureFont(); squeeze = false; }
    } else if (arg.startsWith('-') && arg !== '-') { ctx.stderr('Usage: figlet [-c|-l|-r] [-w COLUMNS] [-f standard|future] [MESSAGE]\n'); return 1; } else words.push(arg);
  }
  const text = words.length ? words.join(' ') : ctx.stdin.replace(/\n$/, '');
  if (!text) { ctx.stderr('figlet: give it something to write, such as: figlet Hello\n'); return 1; }
  for (const block of banner(text.slice(0, 2000), font, columns, squeeze)) {
    const space = Math.max(0, columns - block[0]!.length);
    const indent = ' '.repeat(align === 'c' ? Math.floor(space / 2) : align === 'r' ? space : 0);
    ctx.stdout(`${block.map(row => indent + row).join('\n')}\n`);
  }
  return 0;
};

export const toilet: Tool = ctx => {
  const words: string[] = [], filters = new Set<string>();
  let font = 'future';
  for (let at = 0; at < ctx.args.length; at++) {
    const arg = ctx.args[at]!;
    if (arg === '--gay' || arg === '--metal') filters.add(arg.slice(2));
    else if (arg === '-F' || arg === '--filter') for (const name of (ctx.args[++at] ?? '').split(':')) filters.add(name);
    else if (arg === '-f' || arg === '--font') font = ctx.args[++at] ?? '';
    else if (arg.startsWith('-') && arg !== '-') { ctx.stderr('Usage: toilet [-f standard|future] [--gay] [--metal] [-F border] [MESSAGE]\n'); return 1; } else words.push(arg);
  }
  if (!['standard', 'future'].includes(font)) { ctx.stderr(`toilet: could not find font “${font}” (this one has standard and future)\n`); return 1; }
  if ([...filters].some(name => !['gay', 'metal', 'border'].includes(name))) { ctx.stderr('toilet: known filters are gay, metal and border\n'); return 1; }
  const text = words.length ? words.join(' ') : ctx.stdin.replace(/\n$/, '');
  if (!text) { ctx.stderr('toilet: give it something to write, such as: toilet --gay Hello\n'); return 1; }
  let rows = banner(text.slice(0, 2000), font === 'future' ? futureFont() : standardFont(), ctx.terminal?.columns ?? 80, font !== 'future').flat();
  if (filters.has('border')) {
    const wide = Math.max(...rows.map(width));
    rows = [`┌${'─'.repeat(wide)}┐`, ...rows.map(row => `│${row.padEnd(wide)}│`), `└${'─'.repeat(wide)}┘`];
  }
  if (ctx.stdoutIsTerminal && filters.has('gay')) rows = rows.map(rainbow);
  else if (ctx.stdoutIsTerminal && filters.has('metal')) rows = rows.map((row, at) => paint(['1;34', '34', '1;37', '37'][Math.floor(at / Math.max(1, rows.length / 4))] ?? '37', row));
  ctx.stdout(`${rows.join('\n')}\n`);
  return 0;
};

/** Each design turns lines of equal width into a finished drawing. */
const DESIGNS: Record<string, [about: string, draw: (lines: string[], wide: number) => string[]]> = {
  c: ['a comment in C code', (lines, wide) => [`/${'*'.repeat(wide + 4)}/`, ...lines.map(line => `/* ${line} */`), `/${'*'.repeat(wide + 4)}/`]],
  shell: ['a comment in a shell script', (lines, wide) => ['#'.repeat(wide + 4), ...lines.map(line => `# ${line} #`), '#'.repeat(wide + 4)]],
  stone: ['a plain box', (lines, wide) => [`+${'-'.repeat(wide + 2)}+`, ...lines.map(line => `| ${line} |`), `+${'-'.repeat(wide + 2)}+`]],
  round: ['a box with soft corners', (lines, wide) => [`╭${'─'.repeat(wide + 2)}╮`, ...lines.map(line => `│ ${line} │`), `╰${'─'.repeat(wide + 2)}╯`]],
  parchment: ['an old scroll', (lines, wide) => [` ${'_'.repeat(wide + 6)}`, `/\\${' '.repeat(wide + 5)}\\`, `\\_|${' '.repeat(wide + 4)}|`, ...lines.map(line => `  |  ${line}  |`), `  |   ${'_'.repeat(wide + 1)}|_`, `   \\_/${'_'.repeat(wide + 1)}/`]],
  cat: ['a cat looking over the edge', (lines, given) => {
    const wide = Math.max(given, 14);
    return ['     /\\_/\\', '    ( o.o )', ` .--( > ^ < )${'-'.repeat(wide - 9)}.`, ...lines.map(line => ` | ${line.padEnd(wide)} |`), ` '${'-'.repeat(wide + 2)}'`];
  }],
  tux: ['held up by Tux', (lines, wide) => [` ${'_'.repeat(wide + 2)}`, ...lines.map(line => `| ${line} |`), `|${'_'.repeat(wide + 2)}|`, '      ||  .--.', '      || |o_o |', '      || |:_/ |', '     (_)//   \\ \\', '       (|     | )', "      /'\\_   _/`\\", '      \\___)=(___/']],
};

export const boxes: Tool = ctx => {
  let design = 'stone';
  const args = [...ctx.args];
  while (args.length) {
    const arg = args.shift()!;
    if (arg === '-l') {
      for (const [name, [about, draw]] of Object.entries(DESIGNS)) ctx.stdout(`${name} (${about}):\n${draw(['Your text'], 9).join('\n')}\n\n`);
      return 0;
    }
    if (arg === '-d') design = args.shift() ?? '';
    else { ctx.stderr("Usage: echo TEXT | boxes [-d DESIGN]\nboxes -l shows every design.\n"); return 1; }
  }
  if (!Object.hasOwn(DESIGNS, design)) { ctx.stderr(`boxes: unknown box design -- ${design}. Known: ${Object.keys(DESIGNS).join(', ')}\n`); return 1; }
  const lines = ctx.stdin.replace(/\n$/, '').split('\n').map(line => line.replace(/\t/g, '    ').replace(/\x1b\[[0-9;]*m/g, ''));
  if (!ctx.stdin) { ctx.stderr('boxes: pipe some text in, such as: echo Hello | boxes -d cat\n'); return 1; }
  const wide = Math.max(...lines.map(width));
  ctx.stdout(`${DESIGNS[design]![1](lines.map(line => line + ' '.repeat(wide - width(line))), wide).join('\n')}\n`);
  return 0;
};

// The cat, one letter per pixel. Two rows of pixels fit in one line of text, using half blocks.
const CAT = [
  '..kkkkkkkkkkkkkk........', '.kbbbbbbbbbbbbbbk.......', 'kbbpppppppppppbbk.......', 'kbppprppppprpppbk.kk....', 'kbpppppppkkpppppbkggk...',
  'kbprpppppkggkppppkgggk..', 'kbpppppppkgggkkkkggggk..', 'kbppppprpkgggggggggggk..', 'kbpprpppkggwkggggwkggk..', 'kbppppppkggkkgkggkkggk..',
  'kbbpprppkgrrggggggrrgk..', '.kbbpppppkggkkkkkkggk...', '..kkkkkkkkkgggggggkk....', '.kggk..kggkkkkkggk......', '.kkk....kkk...kkk.......',
];
const COLOURS: Record<string, number> = { k: 16, b: 223, p: 218, r: 205, g: 245, w: 231 };
const STRIPES = [196, 208, 226, 46, 39, 93];

export const nyancat: Tool = ctx => fullScreen(ctx, 'nyancat', async (tty, draw) => {
  const started = Date.now();
  const stars = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), speed: 1 + random(2) }));
  for (let frame = 0; !ctx.signal?.aborted; frame++) {
    const columns = Math.max(20, tty.columns), rows = Math.max(4, tty.rows - 1) * 2;
    const sky = 17, left = Math.max(0, Math.floor((columns - 24) / 2)), top = Math.max(0, Math.floor((rows - 15) / 2)) + (frame % 4 < 2 ? 0 : 1);
    const pixels = Array.from({ length: rows }, () => Array<number>(columns).fill(sky));
    for (const star of stars) {
      const x = ((Math.floor(star.x * columns) - frame * star.speed) % columns + columns) % columns, y = Math.floor(star.y * rows);
      pixels[y]![x] = 231;
      if (frame % 6 < 2 && x > 0 && x < columns - 1) pixels[y]![x - 1] = pixels[y]![x + 1] = 189;
    }
    for (let x = 0; x < left + 2; x++) STRIPES.forEach((colour, stripe) => {
      const wave = Math.floor((x + frame) / 4) % 2, y = top - (frame % 4 < 2 ? 0 : 1) + 2 + stripe * 2 + wave;
      for (const row of [y, y + 1]) if (pixels[row]) pixels[row]![x] = colour;
    });
    CAT.forEach((line, y) => [...line].forEach((pixel, x) => { if (pixel !== '.' && pixels[top + y] && left + x < columns) pixels[top + y]![left + x] = COLOURS[pixel]!; }));
    const lines: string[] = [];
    for (let y = 0; y < rows; y += 2) {
      let line = '', last = '';
      for (let x = 0; x < columns; x++) {
        const colours = `38;5;${pixels[y]![x]};48;5;${pixels[y + 1]![x]}`;
        line += `${colours === last ? '' : `\x1b[${colours}m`}▀`;
        last = colours;
      }
      lines.push(line);
    }
    draw([...lines, paint(1, `You have nyaned for ${Math.floor((Date.now() - started) / 1000)} seconds! Press q to stop.`)]);
    if (['q', 'esc'].includes(await tty.readKey(90) ?? '')) return;
  }
});

/** Grows a tree: one trunk that splits into wandering branches, each ending in leaves. */
function* grow(columns: number, rows: number, life: number): Generator<Map<string, string>> {
  const cells = new Map<string, string>();
  const put = (x: number, y: number, text: string, colour: string) => [...text].forEach((char, at) => {
    if (char !== ' ' && x + at >= 0 && x + at < columns && y >= 0 && y < rows) cells.set(`${x + at},${y}`, paint(colour, char));
  });
  const queue: { x: number; y: number; life: number; kind: 'trunk' | 'left' | 'right' | 'leaf'; age: number }[] = [{ x: Math.floor(columns / 2), y: rows - 1, life, kind: 'trunk', age: 0 }];
  while (queue.length && cells.size < 4000) {
    // Taking branches in turn makes the whole tree grow at once.
    const tip = queue.shift()!;
    if (tip.life <= 0) continue;
    let dx = random(3) - 1, dy = -1;
    if (tip.kind === 'trunk') {
      dy = tip.age < 3 || random(10) < 6 ? -1 : 0;
      if (tip.age < 3) dx = random(2) ? 0 : random(3) - 1;
      if (tip.age > 2 && (tip.life < 5 || random(5) === 0)) queue.push({ ...tip, kind: random(2) ? 'left' : 'right', life: Math.floor(tip.life / 2) + 3 + random(4), age: 0 });
    } else if (tip.kind !== 'leaf') {
      dx = (tip.kind === 'left' ? -1 : 1) * (random(10) < 8 ? 1 + random(2) : 0);
      dy = random(10) < 3 ? -1 : random(10) === 0 ? 1 : 0;
    } else { dx = random(5) - 2; dy = random(4) === 0 ? 1 : -random(2); }
    const x = tip.x + dx, y = Math.min(rows - 1, tip.y + dy);
    if (tip.kind === 'leaf' || (tip.kind !== 'trunk' && tip.life < 3)) {
      put(x - 1, y, ['&&&', '&&', ' &&', '&'][random(4)]!, ['32', '1;32', '32', '33'][random(4)]!);
      if (tip.kind !== 'leaf') for (let leaves = 0; leaves < 3; leaves++) queue.push({ x, y, life: 3 + random(4), kind: 'leaf', age: 0 });
    } else put(x, y, dy === 0 ? (tip.kind === 'trunk' ? '/~' : tip.kind === 'left' ? '\\_' : '_/') : dx < 0 ? '\\|' : dx > 0 ? '|/' : '/|\\', random(3) ? '33' : '1;33');
    if (tip.life === 1 && tip.kind === 'trunk') for (let leaves = 0; leaves < 6; leaves++) queue.push({ x, y, life: 4 + random(4), kind: 'leaf', age: 0 });
    queue.push({ ...tip, x, y, life: tip.life - 1, age: tip.age + 1 });
    yield cells;
  }
}
const POT = [':___________./~~~\\.___________:', ' \\                           / ', '  \\_________________________/  ', '  (_)                     (_)  '];

export const cbonsai: Tool = async ctx => {
  const live = ctx.args.some(arg => ['-l', '--live', '-i', '--infinite'].includes(arg)), forever = ctx.args.some(arg => ['-i', '--infinite'].includes(arg));
  if (ctx.args.some(arg => !['-l', '--live', '-i', '--infinite', '-p', '--print'].includes(arg))) { ctx.stderr('Usage: cbonsai [-l] [-i]\n  -l  watch it grow\n  -i  keep growing new trees\n'); return 1; }
  const color = painter(ctx);
  const render = (cells: Map<string, string>, columns: number, rows: number) => [
    ...Array.from({ length: rows }, (_, y) => Array.from({ length: columns }, (_, x) => cells.get(`${x},${y}`) ?? ' ').join('').trimEnd()),
    ...POT.map((line, at) => ' '.repeat(Math.max(0, Math.floor(columns / 2) - 15)) + (at ? color(90, line) : color(32, line))),
  ];
  const plain = (cells: Map<string, string>) => (ctx.stdoutIsTerminal ? cells : new Map([...cells].map(([at, cell]) => [at, cell.replace(/\x1b\[[0-9;]*m/g, '')])));
  if (live && ctx.tty) {
    return fullScreen(ctx, 'cbonsai', async (tty, draw) => {
      do {
        const columns = Math.min(tty.columns, 90), rows = Math.max(6, tty.rows - 6);
        const show = (cells: Map<string, string>, hint: string) => draw([...render(cells, columns, rows).map(line => ' '.repeat(Math.floor((tty.columns - columns) / 2)) + line), '', paint(90, hint)]);
        let cells = new Map<string, string>(), step = 0;
        for (cells of grow(columns, rows, Math.min(32, rows + 8))) {
          if (++step % 3) continue;
          show(cells, 'Growing… press q to stop');
          const key = await tty.readKey(35);
          if (key === 'q' || key === 'esc' || ctx.signal?.aborted) return;
        }
        show(cells, forever ? 'Another one soon… press q to stop' : 'Press any key to finish');
        const key = await tty.readKey(forever ? 4000 : undefined);
        if (key === 'q' || key === 'esc') return;
      } while (forever && !ctx.signal?.aborted);
    });
  }
  const columns = Math.min(ctx.terminal?.columns ?? 80, 90), rows = Math.max(8, Math.min((ctx.terminal?.rows ?? 24) - 6, 26));
  let cells = new Map<string, string>();
  for (cells of grow(columns, rows, Math.min(32, rows + 8)));
  const lines = render(plain(cells), columns, rows);
  while (lines.length && !lines[0]!.trim()) lines.shift();
  ctx.stdout(`${lines.join('\n')}\n`);
  return 0;
};

