import type { CommandContext, Tty } from '@tuxos/shell';

export type Tool = (ctx: CommandContext) => number | Promise<number>;

export interface Entry { name: string; kind: 'file' | 'dir'; owner: string; mode: number; size: number; mtime: number }

const REASONS: Record<string, string> = { ENOENT: 'No such file or directory', EACCES: 'Permission denied', EISDIR: 'Is a directory', ENOTDIR: 'Not a directory' };
export const reason = (code: string, message = 'Input/output error') => REASONS[code] ?? message;

export const paint = (code: string | number, text: string) => (text ? `\x1b[${code}m${text}\x1b[0m` : '');
/** Colours only on a terminal, so pipes and files get plain text. */
export const painter = (ctx: CommandContext) => (code: string | number, text: string) => (ctx.stdoutIsTerminal ? paint(code, text) : text);
export const width = (text: string) => [...text.replace(/\x1b\[[0-9;]*m/g, '')].length;

export function stat(ctx: CommandContext, path: string): Entry | undefined {
  const result = ctx.dispatch<Entry>('fs.stat', { path: ctx.resolve(path) });
  return result.ok ? result.value : undefined;
}

export function list(ctx: CommandContext, path: string): Entry[] {
  const result = ctx.dispatch<Entry[]>('fs.list', { path: ctx.resolve(path) });
  return result.ok ? [...result.value].sort((a, b) => a.name.localeCompare(b.name)) : [];
}

/** A file's text, after saying why if it can't be read. */
export function readFile(ctx: CommandContext, name: string, path: string): string | undefined {
  const result = ctx.dispatch<string>('fs.read', { path: ctx.resolve(path) });
  if (result.ok) return result.value;
  ctx.stderr(`${name}: ${path}: ${reason(result.error.code, result.error.message)}\n`);
  return undefined;
}

export function writeFile(ctx: CommandContext, path: string, content: string): void {
  const result = ctx.dispatch('fs.write', { path: ctx.resolve(path), content });
  if (!result.ok) throw new Error(`${path}: ${reason(result.error.code, result.error.message)}`);
}

export function makeDir(ctx: CommandContext, path: string): void {
  const result = ctx.dispatch('fs.mkdir', { path: ctx.resolve(path), parents: true });
  if (!result.ok) throw new Error(`${path}: ${reason(result.error.code, result.error.message)}`);
}

export const join = (dir: string, name: string) => (dir === '.' ? name : `${dir === '/' ? '' : dir}/${name}`);

/** A .gitignore file's rules, for paths relative to its folder. Covers the common forms, not every corner of git's syntax. */
export function ignoreRules(text: string): (path: string, dir: boolean) => boolean {
  const rules = text.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#')).map(line => {
    const keep = line.startsWith('!');
    let glob = keep ? line.slice(1) : line;
    const dirOnly = glob.endsWith('/');
    glob = glob.replace(/\/$/, '');
    const anchored = glob.includes('/');
    return { keep, dirOnly, regex: new RegExp(`^${anchored ? '' : '(?:.*/)?'}${globSource(glob.replace(/^\//, ''))}$`) };
  });
  return (path, dir) => rules.reduce((ignored, rule) => (rule.dirOnly && !dir) || !rule.regex.test(path) ? ignored : !rule.keep, false);
}

export function globSource(glob: string): string {
  return glob.replace(/\*\*\/|\*\*|\*|\?|\{[^{}]*\}|\[[^\]]*\]|[\\^$.|+(){}[\]]/g, part => {
    if (part === '**/') return '(?:.*/)?';
    if (part === '**') return '.*';
    if (part === '*') return '[^/]*';
    if (part === '?') return '[^/]';
    if (part.length > 1 && part[0] === '{') return `(?:${part.slice(1, -1).split(',').map(globSource).join('|')})`;
    if (part.length > 1) return part.replace('[!', '[^');
    return `\\${part}`;
  });
}

/** Files and folders below `root`, as rg and fd see them: no hidden entries, and nothing .gitignore excludes. */
export function* walk(ctx: CommandContext, root: string, options: { hidden?: boolean; ignored?: boolean; skip?: string } = {}): Generator<{ path: string; entry: Entry }> {
  const seen = { count: 0 };
  function* visit(dir: string, rules: { base: string; test: ReturnType<typeof ignoreRules> }[]): Generator<{ path: string; entry: Entry }> {
    const file = options.ignored ? undefined : ctx.dispatch<string>('fs.read', { path: ctx.resolve(join(dir, '.gitignore')) });
    const active = file?.ok ? [...rules, { base: dir, test: ignoreRules(file.value) }] : rules;
    for (const entry of list(ctx, dir)) {
      if (ctx.signal?.aborted || ++seen.count > 20_000) return;
      if (entry.name === options.skip || (entry.name.startsWith('.') && !options.hidden)) continue;
      const path = join(dir, entry.name);
      if (active.some(rule => rule.test(rule.base === '.' ? path : path.slice(rule.base === '/' ? 1 : rule.base.length + 1), entry.kind === 'dir'))) continue;
      yield { path, entry };
      if (entry.kind === 'dir') yield* visit(path, active);
    }
  }
  yield* visit(root, []);
}

/** Text from the named files, or from the pipe when there are none. */
export function input(ctx: CommandContext, name: string, files: string[]): string | undefined {
  if (!files.length) return ctx.stdin;
  let text = '';
  for (const file of files) {
    const read = file === '-' ? ctx.stdin : readFile(ctx, name, file);
    if (read === undefined) return undefined;
    text += read;
  }
  return text;
}

/** Runs a full-screen program on the terminal's second screen, so the earlier output is back when it ends. */
export async function fullScreen(ctx: CommandContext, name: string, run: (tty: Tty, draw: (lines: string[]) => void) => Promise<unknown>): Promise<number> {
  const tty = ctx.tty;
  if (!tty) {
    ctx.stderr(`${name}: this needs a terminal window\n`);
    return 1;
  }
  let size = '';
  // Redraws in place: clearing first would flicker.
  const draw = (lines: string[]) => {
    const now = `${tty.columns}x${tty.rows}`;
    const clear = now === size ? '' : '\x1b[2J';
    size = now;
    tty.write(`${clear}\x1b[H${lines.slice(0, tty.rows).map(line => `${line}\x1b[0m\x1b[K`).join('\r\n')}\x1b[J`);
  };
  tty.write('\x1b[?1049h\x1b[?25l\x1b[2J');
  try {
    await run(tty, draw);
  } finally {
    tty.write('\x1b[0m\x1b[?25h\x1b[?1049l');
  }
  return ctx.signal?.aborted ? 130 : 0;
}

/** Cuts or pads to exactly `size` columns, keeping colours. */
export function fit(text: string, size: number): string {
  let seen = 0;
  let out = '';
  for (const part of text.match(/\x1b\[[0-9;]*m|[\s\S]/gu) ?? []) {
    if (part.startsWith('\x1b')) { out += part; continue; }
    if (seen >= size) continue;
    out += part;
    seen += 1;
  }
  return out + ' '.repeat(Math.max(0, size - seen));
}

export const centre = (lines: string[], columns: number, rows: number, wide = Math.max(...lines.map(width))) => [
  ...Array<string>(Math.max(0, Math.floor((rows - lines.length) / 2))).fill(''),
  ...lines.map(line => ' '.repeat(Math.max(0, Math.floor((columns - wide) / 2))) + line),
];

export const random = (limit: number) => Math.floor(Math.random() * limit);
export const human = (bytes: number) => {
  let value = bytes;
  for (const unit of ['B', 'KiB', 'MiB', 'GiB']) {
    if (value < 1024 || unit === 'GiB') return `${unit === 'B' ? value : value.toFixed(1)} ${unit}`;
    value /= 1024;
  }
  return '';
};
