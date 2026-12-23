// batcat, rg, fdfind, eza and file.
import { globSource, join, list, paint, painter, readFile, stat, walk, width, type Entry, type Tool } from './shared';
import type { CommandContext } from '@tuxos/shell';

const KEYWORDS = /^(?:and|as|async|await|bool|break|case|catch|char|class|const|continue|def|default|do|done|elif|else|enum|esac|except|export|extends|false|False|fi|finally|float|for|from|func|function|if|import|in|int|interface|let|local|new|nil|None|not|null|or|package|pass|print|private|public|raise|return|self|static|struct|switch|then|this|throw|true|True|try|type|undefined|var|void|while|with|yield|echo|cd|sudo|apt)$/;
const HASH = new Set(['sh', 'bash', 'py', 'yml', 'yaml', 'toml', 'conf', 'cfg', 'ini', 'rb', 'gitignore', 'Dockerfile', 'Makefile']);

/** Enough colour to make code readable, not a full parser. */
function highlight(line: string, kind: string): string {
  if (kind === 'md') return /^#+ /.test(line) ? paint('1;34', line) : line.replace(/`[^`]+`/g, code => paint(32, code)).replace(/\*\*[^*]+\*\*/g, bold => paint(1, bold));
  if (kind === 'txt' || !kind) return line;
  const comment = HASH.has(kind) ? '#.*' : kind === 'css' || kind === 'html' || kind === 'json' ? '/\\*.*?\\*/' : '//.*|/\\*.*?\\*/';
  return line.replace(new RegExp(`(?<!\\S)(?:${comment})|"(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\\$\\{?\\w+\\}?|\\b\\d+(?:\\.\\d+)?\\b|[A-Za-z_]\\w*`, 'g'), part => {
    if (/^(?:#|\/\/|\/\*)/.test(part)) return paint(90, part);
    if (/^["']/.test(part)) return paint(33, part);
    if (/^\$/.test(part)) return paint(36, part);
    if (/^\d/.test(part)) return paint(35, part);
    return KEYWORDS.test(part) ? paint(31, part) : part;
  });
}
const kindOf = (path: string, text: string) => {
  const name = path.split('/').at(-1)!;
  return /^#!.*\b(?:sh|bash)\b/.test(text) ? 'sh' : /^#!.*python/.test(text) ? 'py' : name.replace(/^.*\./, '');
};

export const batcat: Tool = ctx => {
  const files: string[] = [];
  let style = 'full', kind = '', range: [number, number] = [1, Infinity];
  for (let at = 0; at < ctx.args.length; at++) {
    const [arg, given] = ctx.args[at]!.split(/=(.*)/s) as [string, string | undefined];
    const value = () => given ?? ctx.args[++at] ?? '';
    if (arg === '-p' || arg === '--plain' || arg === '-pp') style = 'plain';
    else if (arg === '-n' || arg === '--number') style = 'numbers';
    else if (arg === '--style') style = value();
    else if (arg === '-l' || arg === '--language') kind = value();
    else if (arg === '-r' || arg === '--line-range') { const [from, to] = value().split(':'); range = [Number(from) || 1, to === undefined ? Number(from) : Number(to) || Infinity]; }
    else if (arg === '--paging' || arg === '--color' || arg === '--theme') value();
    else if (arg.startsWith('-') && arg !== '-') { ctx.stderr(`error: unexpected argument '${arg}' found\n\nUsage: batcat [-p] [-n] [-l LANGUAGE] [-r FROM:TO] [FILE]...\n`); return 2; } else files.push(ctx.args[at]!);
  }
  let code = 0;
  for (const file of files.length ? files : ['-']) {
    const text = file === '-' ? ctx.stdin : readFileFor(ctx, '[bat error]', file);
    if (text === undefined) { code = 1; continue; }
    const lines = text.replace(/\n$/, '').split('\n');
    // Piped on, it behaves exactly like cat.
    if (!ctx.stdoutIsTerminal) { ctx.stdout(range[0] === 1 && range[1] === Infinity ? text : `${lines.slice(range[0] - 1, range[1]).join('\n')}\n`); continue; }
    const language = kind || kindOf(file, text), columns = Math.min(ctx.terminal?.columns ?? 80, 200);
    const rows = lines.slice(range[0] - 1, range[1]).map((line, at) => ({ number: at + range[0], text: highlight(line, language) }));
    if (style === 'plain') { ctx.stdout(`${rows.map(row => row.text).join('\n')}\n`); continue; }
    if (style === 'numbers') { ctx.stdout(`${rows.map(row => `${paint(90, String(row.number).padStart(4))} ${row.text}`).join('\n')}\n`); continue; }
    const rule = (joint: string) => paint(90, `${'─'.repeat(7)}${joint}${'─'.repeat(Math.max(0, columns - 8))}`);
    ctx.stdout([rule('┬'), `${' '.repeat(7)}${paint(90, '│')} ${file === '-' ? paint(1, 'STDIN') : `File: ${paint(1, file)}`}`, rule('┼'),
      ...rows.map(row => `${paint(90, `${String(row.number).padStart(4)}   │`)} ${row.text}`), rule('┴')].join('\n') + '\n');
  }
  return code;
};

function readFileFor(ctx: CommandContext, name: string, file: string): string | undefined {
  if (stat(ctx, file)?.kind === 'dir') { ctx.stderr(`${name}: '${file}' is a directory.\n`); return undefined; }
  return readFile(ctx, name, file);
}

const TYPES: Record<string, string> = { sh: '*.{sh,bash}', py: '*.py', js: '*.{js,mjs,jsx}', ts: '*.{ts,tsx}', md: '*.{md,markdown}', markdown: '*.{md,markdown}', json: '*.json', txt: '*.txt', html: '*.{html,htm}', css: '*.css', yaml: '*.{yml,yaml}', c: '*.{c,h}' };

export const rg: Tool = ctx => {
  const words: string[] = [], globs: { keep: boolean; regex: RegExp }[] = [];
  const on = new Set<string>();
  const patterns: string[] = [];
  let before = 0, after = 0, limit = Infinity;
  const LONG: Record<string, string> = { '--ignore-case': 'i', '--smart-case': 'S', '--files-with-matches': 'l', '--count': 'c', '--invert-match': 'v', '--word-regexp': 'w', '--fixed-strings': 'F', '--line-number': 'n', '--no-line-number': 'N', '--only-matching': 'o', '--hidden': '.', '--no-ignore': 'u', '--files': 'files', '--case-sensitive': 's' };
  const glob = (text: string, keep = !text.startsWith('!')) => { const plain = text.replace(/^!/, ''); globs.push({ keep, regex: new RegExp(`${plain.includes('/') ? '^' : '(?:^|/)'}${globSource(plain)}$`) }); };
  for (let at = 0; at < ctx.args.length; at++) {
    const arg = ctx.args[at]!;
    if (LONG[arg]) { on.add(LONG[arg]!); continue; }
    if (!arg.startsWith('-') || arg === '-') { words.push(arg); continue; }
    if (arg === '--') { words.push(...ctx.args.slice(at + 1)); break; }
    const match = /^-([A-Za-z.]*?)([egtABCm])(.*)$/.exec(arg);
    const flags = match ? match[1]! : arg.slice(1);
    if (arg.startsWith('--') || [...flags].some(flag => !'iSlcvwFnNousH.'.includes(flag))) { ctx.stderr(`rg: unrecognized flag ${arg}\n`); return 2; }
    for (const flag of flags) { if (flag === 'u' && on.has('u')) on.add('.'); on.add(flag); }
    if (!match) continue;
    const value = match[3] || ctx.args[++at];
    if (value === undefined) { ctx.stderr(`rg: missing value for flag -${match[2]}\n`); return 2; }
    if (match[2] === 'e') patterns.push(value);
    else if (match[2] === 'g') glob(value);
    else if (match[2] === 't') { if (!TYPES[value]) { ctx.stderr(`rg: unrecognized file type: ${value}\n`); return 2; } glob(TYPES[value]!, true); }
    else if (match[2] === 'm') limit = Number(value) || 0;
    else { if (match[2] !== 'A') before = Number(value) || 0; if (match[2] !== 'B') after = Number(value) || 0; }
  }
  const allowed = (path: string) => globs.every(rule => rule.keep || !rule.regex.test(path)) && (!globs.some(rule => rule.keep) || globs.some(rule => rule.keep && rule.regex.test(path)));
  const listing = on.has('files');
  if (!listing && !patterns.length && words.length) patterns.push(words.shift()!);
  if (!patterns.length && !listing) { ctx.stderr('rg: a search needs a pattern, such as: rg hello\n'); return 2; }
  let regex: RegExp;
  try {
    let source = patterns.map(pattern => { const text = on.has('F') ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pattern; return patterns.length > 1 ? `(?:${text})` : text; }).join('|');
    if (on.has('w')) source = `\\b(?:${source})\\b`;
    regex = new RegExp(source, on.has('i') || (on.has('S') && !/[A-Z]/.test(source.replace(/\\[A-Z]/g, ''))) ? 'gi' : 'g');
  } catch (error) { ctx.stderr(`rg: regex parse error:\n    ${patterns.join('|')}\n${error instanceof Error ? error.message : ''}\n`); return 2; }

  const paints = painter(ctx), tty = Boolean(ctx.stdoutIsTerminal);
  let found = false, failed = false, printed = 0;
  const search = (text: string, path: string | undefined) => {
    const lines = text.replace(/\n$/, '').split('\n'), hits: number[] = [];
    for (let at = 0; at < lines.length && hits.length < limit; at++) { regex.lastIndex = 0; if (regex.test(lines[at]!) !== on.has('v')) hits.push(at); }
    if (!hits.length) return;
    found = true;
    const label = path === undefined ? '' : paints(35, path);
    if (on.has('l')) { ctx.stdout(`${label || '<stdin>'}\n`); return; }
    if (on.has('c')) { ctx.stdout(`${label ? `${label}:` : ''}${hits.length}\n`); return; }
    const numbers = on.has('n') || (tty && !on.has('N')), heading = tty && label;
    if (heading) ctx.stdout(`${printed++ ? '\n' : ''}${label}\n`);
    const shown = new Set<number>(), matched = new Set(hits);
    for (const hit of hits) for (let at = Math.max(0, hit - before); at <= Math.min(lines.length - 1, hit + after); at++) shown.add(at);
    let last = -1;
    for (const at of [...shown].sort((a, b) => a - b)) {
      if (last >= 0 && at > last + 1 && (before || after)) ctx.stdout('--\n');
      last = at;
      const mark = matched.has(at) ? ':' : '-';
      const start = `${label && !heading ? `${label}${mark}` : ''}${numbers ? `${paints(32, String(at + 1))}${mark}` : ''}`;
      if (on.has('o') && matched.has(at)) for (const part of lines[at]!.match(regex) ?? []) ctx.stdout(`${start}${paints('1;31', part)}\n`);
      else ctx.stdout(`${start}${matched.has(at) && !on.has('v') && tty ? lines[at]!.replace(regex, part => paint('1;31', part)) : lines[at]}\n`);
    }
  };
  if (!words.length && !listing && ctx.stdin) { search(ctx.stdin, undefined); return found ? 0 : 1; }
  const roots = words.length ? words : ['.'];
  for (const root of roots) {
    const info = stat(ctx, root);
    if (!info) { ctx.stderr(`rg: ${root}: IO error for operation on ${root}: No such file or directory (os error 2)\n`); failed = true; continue; }
    if (info.kind === 'file') {
      if (listing) { ctx.stdout(`${root}\n`); found = true; } else { const text = readFile(ctx, 'rg', root); if (text !== undefined) search(text, roots.length > 1 ? root : undefined); }
      continue;
    }
    for (const { path, entry } of walk(ctx, root, { hidden: on.has('.'), ignored: on.has('u') })) {
      if (entry.kind === 'dir' || !allowed(path)) continue;
      if (listing) { ctx.stdout(`${paints(35, path)}\n`); found = true; continue; }
      const text = ctx.dispatch<string>('fs.read', { path: ctx.resolve(path) });
      if (text.ok) search(text.value, path);
    }
  }
  return failed ? 2 : found ? 0 : 1;
};

export const fdfind: Tool = ctx => {
  const words: string[] = [], extensions: string[] = [];
  const on = new Set<string>();
  let depth = Infinity, kind = '';
  const LONG: Record<string, string> = { '--hidden': 'H', '--no-ignore': 'I', '--glob': 'g', '--ignore-case': 'i', '--case-sensitive': 's', '--absolute-path': 'a', '--full-path': 'p' };
  for (let at = 0; at < ctx.args.length; at++) {
    const arg = ctx.args[at]!;
    if (LONG[arg]) on.add(LONG[arg]!);
    else if (['-e', '--extension'].includes(arg)) extensions.push((ctx.args[++at] ?? '').replace(/^\./, '').toLowerCase());
    else if (['-t', '--type'].includes(arg)) kind = ({ f: 'file', file: 'file', d: 'dir', directory: 'dir' } as Record<string, string>)[ctx.args[++at] ?? ''] ?? '?';
    else if (['-d', '--max-depth'].includes(arg)) depth = Number(ctx.args[++at]) || 1;
    else if (/^-[HIgisap]+$/.test(arg)) for (const flag of arg.slice(1)) on.add(flag);
    else if (arg.startsWith('-') && arg !== '-') { ctx.stderr(`error: unexpected argument '${arg}' found\n\nUsage: fdfind [-H] [-I] [-t f|d] [-e EXTENSION] [-d DEPTH] [PATTERN] [FOLDER]...\n`); return 2; } else words.push(arg);
  }
  if (kind === '?') { ctx.stderr("error: invalid value for '--type': use f for files or d for folders\n"); return 2; }
  const [pattern = '', ...roots] = words;
  let regex: RegExp;
  try { regex = new RegExp(on.has('g') ? `^${globSource(pattern || '*')}$` : pattern, !on.has('s') && (on.has('i') || !/[A-Z]/.test(pattern)) ? 'i' : ''); }
  catch { ctx.stderr(`[fd error]: regex parse error: ${pattern}\nTo search for these exact characters, put a backslash before the special ones.\n`); return 1; }
  const paints = painter(ctx);
  let code = 0;
  for (const root of roots.length ? roots : ['.']) {
    if (stat(ctx, root)?.kind !== 'dir') { ctx.stderr(`[fd error]: Search path '${root}' is not a directory.\n`); code = 1; continue; }
    const base = root === '.' ? 0 : root.replace(/\/$/, '').length + 1;
    for (const { path, entry } of walk(ctx, root.replace(/(.)\/$/, '$1'), { hidden: on.has('H'), ignored: on.has('I') })) {
      if (path.slice(base).split('/').length > depth || (kind && entry.kind !== kind)) continue;
      if (extensions.length && !extensions.some(end => entry.name.toLowerCase().endsWith(`.${end}`))) continue;
      if (!regex.test(on.has('p') ? ctx.resolve(path) : entry.name)) continue;
      const full = on.has('a') ? ctx.resolve(path) : path, cut = full.lastIndexOf('/') + 1;
      ctx.stdout(`${entry.kind === 'dir' ? paints('1;34', `${full}/`) : `${paints('1;34', full.slice(0, cut))}${full.slice(cut)}`}\n`);
    }
  }
  return code;
};

const ICONS: Record<string, string> = { sh: '🔧', py: '🐍', js: '📜', ts: '📜', md: '📝', txt: '📄', json: '🧾', html: '🌐', css: '🎨', png: '🎨', jpg: '🎨', svg: '🎨', mp3: '🎵', wav: '🎵', zip: '📦', tar: '📦' };

export const eza: Tool = ctx => {
  const on = new Set<string>(), paths: string[] = [];
  const LONG: Record<string, string> = { '--all': 'a', '--long': 'l', '--tree': 'T', '--oneline': '1', '--reverse': 'r', '--header': 'h', '--icons': 'icons', '--only-dirs': 'D', '--group-directories-first': 'first', '--git': 'git' };
  let level = Infinity, sort = 'name';
  for (let at = 0; at < ctx.args.length; at++) {
    const [arg, value] = ctx.args[at]!.split(/=(.*)/s) as [string, string | undefined];
    if (LONG[arg]) on.add(LONG[arg]!);
    else if (arg === '-L' || arg === '--level') level = Number(value ?? ctx.args[++at]) || 1;
    else if (arg === '-s' || arg === '--sort') sort = value ?? ctx.args[++at] ?? 'name';
    else if (/^-[alT1rhD]+$/.test(arg)) for (const flag of arg.slice(1)) on.add(flag);
    else if (arg.startsWith('-') && arg !== '-') { ctx.stderr(`eza: Unknown argument ${arg}\nUsage: eza [-a] [-l] [-T] [-L LEVEL] [-r] [-1] [-D] [-s name|size|modified|extension] [--icons] [PATH]...\n`); return 3; } else paths.push(arg);
  }
  const paints = painter(ctx);
  const order: Record<string, (a: Entry, b: Entry) => number> = {
    name: (a, b) => a.name.localeCompare(b.name), size: (a, b) => a.size - b.size, modified: (a, b) => a.mtime - b.mtime,
    extension: (a, b) => a.name.replace(/^.*\./, '').localeCompare(b.name.replace(/^.*\./, '')) || a.name.localeCompare(b.name),
  };
  if (!order[sort]) { ctx.stderr(`eza: Unknown sort field ${sort}\n`); return 3; }
  const entries = (path: string) => {
    const all = list(ctx, path).filter(entry => (on.has('a') || !entry.name.startsWith('.')) && (!on.has('D') || entry.kind === 'dir')).sort(order[sort]);
    if (on.has('r')) all.reverse();
    return on.has('first') ? [...all.filter(entry => entry.kind === 'dir'), ...all.filter(entry => entry.kind === 'file')] : all;
  };
  // An icon is drawn two columns wide but counted as one, so a second space keeps it off the name.
  const label = (entry: Entry) => {
    const end = entry.name.replace(/^.*\./, '');
    const icon = on.has('icons') ? `${entry.kind === 'dir' ? '📁' : ICONS[end] ?? '📄'}  ` : '';
    const colour = entry.kind === 'dir' ? '1;34' : entry.mode & 0o111 ? '1;32' : /^(?:zip|tar|gz|deb)$/.test(end) ? 31 : /^(?:png|jpg|svg|mp3|wav|mp4)$/.test(end) ? 35 : /^(?:md|txt)$/.test(end) && /^readme/i.test(entry.name) ? '1;33' : '';
    return icon + (colour ? paints(colour, entry.name) : entry.name);
  };
  const size = (entry: Entry) => (entry.kind === 'dir' ? '-' : entry.size < 1000 ? String(entry.size) : entry.size < 1e6 ? `${(entry.size / 1000).toFixed(entry.size < 1e4 ? 1 : 0)}k` : `${(entry.size / 1e6).toFixed(1)}M`);
  const bits = (entry: Entry) => [...`${entry.kind === 'dir' ? 'd' : '.'}${[6, 3, 0].map(shift => ['r', 'w', 'x'].map((char, at) => (entry.mode & (1 << (shift + 2 - at)) ? char : '-')).join('')).join('')}`]
    .map(char => paints(({ d: '1;34', r: '1;33', w: '1;31', x: '1;32' } as Record<string, string>)[char] ?? 90, char)).join('');
  const when = (entry: Entry) => { const date = new Date(entry.mtime); return `${String(date.getDate()).padStart(2)} ${date.toLocaleString('en', { month: 'short' })} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`; };
  const show = (rows: { entry: Entry; tree: string }[]) => {
    if (on.has('l')) {
      const sizes = Math.max(4, ...rows.map(row => size(row.entry).length)), owners = Math.max(4, ...rows.map(row => row.entry.owner.length));
      if (on.has('h')) ctx.stdout(`${paints(4, 'Permissions')} ${paints(4, 'Size'.padStart(sizes))} ${paints(4, 'User'.padEnd(owners))} ${paints(4, 'Date Modified')} ${paints(4, 'Name')}\n`);
      for (const { entry, tree } of rows) ctx.stdout(`${bits(entry)}${on.has('h') ? ' ' : ''} ${paints(entry.kind === 'dir' ? 90 : '1;32', size(entry).padStart(sizes))} ${paints('1;33', entry.owner.padEnd(owners))} ${paints(34, when(entry).padEnd(on.has('h') ? 13 : 12))} ${paints(90, tree)}${label(entry)}\n`);
    } else if (on.has('T') || on.has('1') || !ctx.stdoutIsTerminal) for (const { entry, tree } of rows) ctx.stdout(`${paints(90, tree)}${label(entry)}\n`);
    else {
      const names = rows.map(row => label(row.entry)), columns = ctx.terminal?.columns ?? 80;
      // As many columns as fit, filled downwards like ls.
      let lines = 1;
      const table = () => Array.from({ length: Math.ceil(names.length / lines) }, (_, at) => names.slice(at * lines, (at + 1) * lines));
      const wide = (column: string[]) => Math.max(...column.map(name => width(name)));
      while (lines < names.length && table().reduce((sum, column) => sum + wide(column) + 2, -2) > columns) lines++;
      const grid = table();
      for (let row = 0; row < lines && names.length; row++) ctx.stdout(`${grid.map((column, at) => (column[row] ? column[row] + (at < grid.length - 1 ? ' '.repeat(wide(column) - width(column[row]!) + 2) : '') : '')).join('').trimEnd()}\n`);
    }
  };
  let code = 0;
  const targets = paths.length ? paths : ['.'];
  for (const [at, path] of targets.entries()) {
    const info = stat(ctx, path);
    if (!info) { ctx.stderr(`"${path}": No such file or directory (os error 2)\n`); code = 2; continue; }
    if (info.kind === 'file') { show([{ entry: { ...info, name: path }, tree: '' }]); continue; }
    if (targets.length > 1 && !on.has('T')) ctx.stdout(`${at ? '\n' : ''}${path}:\n`);
    if (!on.has('T')) { show(entries(path).map(entry => ({ entry, tree: '' }))); continue; }
    const rows = [{ entry: { ...info, name: path }, tree: '' }];
    const grow = (dir: string, prefix: string, depth: number) => {
      const inside = entries(dir);
      inside.forEach((entry, index) => {
        const last = index === inside.length - 1;
        rows.push({ entry, tree: `${prefix}${last ? '└── ' : '├── '}` });
        if (entry.kind === 'dir' && depth < level) grow(join(dir, entry.name), `${prefix}${last ? '    ' : '│   '}`, depth + 1);
      });
    };
    grow(path, '', 1);
    show(rows);
  }
  return code;
};

export function describe(name: string, text: string, executable: boolean): string {
  if (!text) return 'empty';
  if (text.length === 1) return 'very short file (no magic)';
  const script = /^#! ?(\S+)(?: +(\S+))?/.exec(text);
  const encoding = /[^\x00-\x7f]/.test(text) ? 'Unicode text, UTF-8 text' : 'ASCII text';
  const run = executable ? ' executable' : '';
  if (script) {
    const program = script[1]!.endsWith('/env') ? script[2] ?? '' : script[1]!.split('/').at(-1)!;
    const kind = /^(?:ba)?sh$|^dash$/.test(program) ? (program === 'bash' ? 'Bourne-Again shell script' : 'POSIX shell script') : /^python/.test(program) ? 'Python script' : `${program} script`;
    return `${kind}, ${encoding} executable`;
  }
  if (text.startsWith('PK\x03\x04')) return 'Zip archive data (TuxOS practice format)';
  if (text.startsWith('{"format":"tuxos-training-tar')) return 'tar archive (TuxOS practice format)';
  if (/^data:image\/(\w+)/.test(text)) return `${/^data:image\/(\w+)/.exec(text)![1]!.toUpperCase()} image data`;
  if (/^\s*<svg[\s>]/.test(text) || (/^\s*<\?xml/.test(text) && text.includes('<svg'))) return 'SVG Scalable Vector Graphics image';
  if (/^\s*<!doctype html|^\s*<html/i.test(text)) return `HTML document, ${encoding}`;
  if (/^\s*[[{]/.test(text)) { try { JSON.parse(text); return 'JSON text data'; } catch { /* Something else that starts with a bracket. */ } }
  if (/^\[Desktop Entry\]/m.test(text)) return `Desktop entry, ${encoding}`;
  if (/^#include\b|\bint main\s*\(/m.test(text)) return `C source, ${encoding}`;
  const endings = text.includes('\r\n') ? ', with CRLF line terminators' : text.includes('\n') ? '' : ', with no line terminators';
  const long = Math.max(...text.split('\n').map(line => line.length));
  return `${encoding}${run}${long > 299 ? `, with very long lines (${long})` : ''}${endings}`;
}

export const file: Tool = ctx => {
  const brief = ctx.args.includes('-b') || ctx.args.includes('--brief'), names = ctx.args.filter(arg => !arg.startsWith('-') || arg === '-');
  const bad = ctx.args.find(arg => arg.startsWith('-') && !['-b', '--brief', '-'].includes(arg));
  if (bad || !names.length) { ctx.stderr(`${bad ? `file: unrecognized option '${bad}'\n` : ''}Usage: file [-b] FILE...\n`); return 1; }
  const wide = Math.max(...names.map(name => name.length));
  for (const name of names) {
    const info = name === '-' ? undefined : stat(ctx, name);
    let says: string;
    if (name === '-') says = describe('', ctx.stdin, false);
    else if (!info) says = `cannot open \`${name}' (No such file or directory)`;
    else if (info.kind === 'dir') says = 'directory';
    else { const read = ctx.dispatch<string>('fs.read', { path: ctx.resolve(name) }); says = read.ok ? describe(name, read.value, Boolean(info.mode & 0o111)) : 'regular file, no read permission'; }
    ctx.stdout(brief ? `${says}\n` : `${`${name === '-' ? '/dev/stdin' : name}:`.padEnd(wide + 1)} ${says}\n`);
  }
  return 0;
};

