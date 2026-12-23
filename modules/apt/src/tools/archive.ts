// zip and unzip. Files in TuxOS hold text, so archives use a small text format behind zip's usual first bytes.
import { join, list, makeDir, readFile, stat, writeFile, type Tool } from './shared';
import type { CommandContext } from '@tuxos/shell';

const MAGIC = 'PK\x03\x04tuxos-practice-zip\n';
interface Item { path: string; content?: string; mode: number; mtime: number }
/** Inside an archive only plain relative paths are allowed, so unpacking can't write outside the chosen folder. */
const safe = (path: string) => path.replace(/^\/+/, '').split('/').filter(part => part && part !== '.' && part !== '..').join('/');

function open(ctx: CommandContext, name: string, path: string): Item[] | undefined {
  const text = readFile(ctx, name, path);
  if (text === undefined) return undefined;
  try {
    if (!text.startsWith(MAGIC)) throw new Error();
    const items = JSON.parse(text.slice(MAGIC.length)) as Item[];
    if (!Array.isArray(items) || items.some(item => typeof item.path !== 'string' || (item.content !== undefined && typeof item.content !== 'string'))) throw new Error();
    return items.map(item => ({ ...item, path: safe(item.path) })).filter(item => item.path);
  } catch {
    ctx.stderr(`${name}:  ${path} is not a zip archive made in TuxOS.\n`);
    return undefined;
  }
}

/** How much packing would save: repeated text shrinks, like in the real program. */
function deflated(text: string): number {
  if (text.length < 20) return 0;
  const seen = new Set<string>();
  for (let at = 0; at < text.length - 3 && at < 20_000; at += 4) seen.add(text.slice(at, at + 4));
  const unique = seen.size / Math.ceil(Math.min(text.length, 20_000) / 4);
  return Math.round(Math.min(98, 30 + (1 - unique) * 68));
}

export const zip: Tool = ctx => {
  const flags = new Set(ctx.args.filter(arg => /^-\w+$/.test(arg)).flatMap(arg => [...arg.slice(1)])), names = ctx.args.filter(arg => !arg.startsWith('-'));
  if ([...flags].some(flag => !'rq9j'.includes(flag)) || names.length < 2) { ctx.stderr('Usage: zip [-r] [-q] ARCHIVE.zip FILE...\n  -r  include everything inside folders\n'); return 16; }
  const target = names[0]!.includes('.') ? names[0]! : `${names[0]}.zip`;
  let items: Item[] = [];
  if (stat(ctx, target)) { const old = open(ctx, 'zip', target); if (!old) return 3; items = old; }
  const added: { item: Item; again: boolean }[] = [];
  let missing = false;
  const add = (path: string) => {
    const info = stat(ctx, path);
    if (!info) { ctx.stderr(`\tzip warning: name not matched: ${path}\n`); missing = true; return; }
    if (ctx.resolve(path) === ctx.resolve(target)) return;
    const inside = safe(flags.has('j') ? path.split('/').at(-1)! : path);
    const keep = (item: Item) => { const at = items.findIndex(old => old.path === item.path); if (at >= 0) items[at] = item; else items.push(item); added.push({ item, again: at >= 0 }); };
    if (info.kind === 'dir') {
      if (inside && !flags.has('j')) keep({ path: inside, mode: info.mode, mtime: info.mtime });
      if (flags.has('r')) for (const entry of list(ctx, path)) add(join(path.replace(/(.)\/$/, '$1'), entry.name));
      return;
    }
    const content = readFile(ctx, 'zip', path);
    if (content !== undefined) keep({ path: inside, content, mode: info.mode, mtime: info.mtime });
  };
  names.slice(1).forEach(add);
  if (!added.length) { ctx.stderr(`\nzip error: Nothing to do! (${target})\n`); return 12; }
  try { writeFile(ctx, target, MAGIC + JSON.stringify(items)); } catch (error) { ctx.stderr(`zip I/O error: ${(error as Error).message}\n`); return 15; }
  if (!flags.has('q')) for (const { item, again } of added) {
    const saved = deflated(item.content ?? '');
    ctx.stdout(`${again ? 'updating' : '  adding'}: ${item.path}${item.content === undefined ? '/' : ''} (${saved ? 'deflated' : 'stored'} ${saved}%)\n`);
  }
  return missing ? 18 : 0;
};

export const unzip: Tool = async ctx => {
  const args = [...ctx.args], names: string[] = [], flags = new Set<string>();
  let into = '.';
  while (args.length) {
    const arg = args.shift()!;
    if (arg === '-d') into = args.shift() ?? '.';
    else if (/^-[loqnt]+$/.test(arg)) for (const flag of arg.slice(1)) flags.add(flag);
    else if (arg.startsWith('-')) { ctx.stderr(`unzip: unknown option ${arg}\n`); return 10; } else names.push(arg);
  }
  const [given, ...only] = names;
  if (!given) { ctx.stderr('Usage: unzip [-l] [-o] [-n] [-q] ARCHIVE.zip [FILE...] [-d FOLDER]\n  -l  only list what is inside\n  -o  replace existing files without asking\n'); return 10; }
  const path = !stat(ctx, given) && stat(ctx, `${given}.zip`) ? `${given}.zip` : given;
  if (!stat(ctx, path)) { ctx.stderr(`unzip:  cannot find or open ${given}, ${given}.zip or ${given}.ZIP.\n`); return 9; }
  const all = open(ctx, 'unzip', path);
  if (!all) return 9;
  const items = all.filter(item => !only.length || only.includes(item.path));
  if (!flags.has('q')) ctx.stdout(`Archive:  ${path}\n`);
  if (flags.has('l')) {
    ctx.stdout('  Length      Date    Time    Name\n---------  ---------- -----   ----\n');
    const bytes = (item: Item) => new TextEncoder().encode(item.content ?? '').length;
    for (const item of items) {
      const date = new Date(item.mtime || 0), two = (value: number) => String(value).padStart(2, '0');
      ctx.stdout(`${String(bytes(item)).padStart(9)}  ${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}   ${item.path}${item.content === undefined ? '/' : ''}\n`);
    }
    ctx.stdout(`---------                     -------\n${String(items.reduce((sum, item) => sum + bytes(item), 0)).padStart(9)}                     ${items.length} file${items.length === 1 ? '' : 's'}\n`);
    return 0;
  }
  if (flags.has('t')) { for (const item of items) ctx.stdout(`    testing: ${item.path.padEnd(24)} OK\n`); ctx.stdout(`No errors detected in compressed data of ${path}.\n`); return 0; }
  let always = flags.has('o'), never = flags.has('n');
  try {
    if (into !== '.') makeDir(ctx, into);
    for (const item of items) {
      const target = join(into.replace(/(.)\/$/, '$1'), item.path);
      if (item.content === undefined) { if (!stat(ctx, target)) { makeDir(ctx, target); if (!flags.has('q')) ctx.stdout(`   creating: ${target}/\n`); } continue; }
      if (stat(ctx, target) && !always) {
        if (never) continue;
        if (!ctx.readLine) { ctx.stderr(`unzip: ${target} already exists. Use -o to replace files or -n to keep them.\n`); return 1; }
        const answer = (await ctx.readLine(`replace ${target}? [y]es, [n]o, [A]ll, [N]one: `))?.trim();
        if (answer === undefined) return 130;
        if (answer === 'A') always = true;
        else if (answer === 'N') { never = true; continue; } else if (answer !== 'y') continue;
      }
      const parent = target.slice(0, Math.max(0, target.lastIndexOf('/')));
      if (parent) makeDir(ctx, parent);
      writeFile(ctx, target, item.content);
      if (item.mode & 0o111) ctx.dispatch('fs.chmod', { path: ctx.resolve(target), mode: item.mode });
      if (!flags.has('q')) ctx.stdout(`  inflating: ${target}\n`);
    }
  } catch (error) { ctx.stderr(`unzip: ${(error as Error).message}\n`); return 50; }
  return 0;
};
