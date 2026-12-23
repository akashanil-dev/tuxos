// ncdu and fzf: programs for looking through things with the keyboard.
import { fit, fullScreen, human, join, list, paint, stat, walk, type Entry, type Tool } from './shared';
import type { CommandContext } from '@tuxos/shell';

interface Node { name: string; path: string; entry: Entry; size: number; items: number; children: Node[] }
function measure(ctx: CommandContext, path: string, entry: Entry, name = entry.name): Node {
  const node: Node = { name, path, entry, size: entry.kind === 'dir' ? 0 : entry.size, items: 0, children: [] };
  if (entry.kind === 'dir') {
    node.children = list(ctx, path).map(child => measure(ctx, join(path, child.name), child));
    for (const child of node.children) { node.size += child.size; node.items += 1 + child.items; }
  }
  return node;
}

export const ncdu: Tool = ctx => {
  const target = ctx.args.find(arg => !arg.startsWith('-')) ?? '.', root = ctx.resolve(target), info = stat(ctx, target);
  if (info?.kind !== 'dir') { ctx.stderr(`ncdu: ${target}: ${info ? 'Not a directory' : 'No such file or directory'}\n`); return 1; }
  return fullScreen(ctx, 'ncdu', async (tty, draw) => {
    let trail = [measure(ctx, root, info, root)], at = 0, top = 0, byName = false, note = '', ask: Node | undefined, help = false;
    while (!ctx.signal?.aborted) {
      const here = trail.at(-1)!, up = trail.length > 1;
      const rows = [...here.children].sort((a, b) => (byName ? a.name.localeCompare(b.name) : b.size - a.size || a.name.localeCompare(b.name)));
      const count = rows.length + (up ? 1 : 0), space = Math.max(1, tty.rows - 3), wide = tty.columns;
      at = Math.max(0, Math.min(at, count - 1));
      top = Math.min(Math.max(top, at - space + 1), at);
      const largest = Math.max(1, ...rows.map(row => row.size));
      const lines = Array.from({ length: count }, (_, index) => {
        const node = up ? rows[index - 1] : rows[index];
        const text = node ? `${human(node.size).padStart(11)} [${'#'.repeat(Math.round(node.size / largest * 10)).padEnd(10)}] ${node.entry.kind === 'dir' ? '/' : ' '}${node.name}` : `${' '.repeat(26)}/..`;
        return index === at ? `\x1b[7m${fit(text, wide)}` : fit(text, wide);
      }).slice(top, top + space);
      if (!count) lines.push('  This folder is empty.');
      const bottom = ask ? paint('1;41', fit(` Delete ${ask.name}${ask.entry.kind === 'dir' ? ` and the ${ask.items} items in it` : ''} for good? y: yes · n: no`, wide))
        : `\x1b[7m${fit(note || ` Total: ${human(here.size)}   Items: ${here.items}   q: quit · Enter: open · ←: back · d: delete · ?: help`, wide)}`;
      draw(help ? [paint(1, 'ncdu help'), '', '↑ ↓  or k j   choose', '→ Enter or l  open the folder', '← or h        go back', 'd             delete the chosen file or folder (asks first)', 'n / s         sort by name / by size', 'q             quit', '', 'Press any key to go back.']
        : [`\x1b[7m${fit(` ncdu ~ Use the arrow keys to look around`, wide)}`, `--- ${here.path} ${'-'.repeat(Math.max(0, wide - here.path.length - 5))}`, ...lines, ...Array<string>(Math.max(0, space - lines.length)).fill(''), bottom]);
      const key = await tty.readKey();
      note = '';
      if (key === null) return;
      if (help) { help = false; continue; }
      const node = up ? rows[at - 1] : rows[at];
      if (ask) {
        if (key === 'y') {
          const gone = ctx.dispatch('fs.remove', { path: ask.path, recursive: ask.entry.kind === 'dir' });
          if (gone.ok) { const { size } = ask, items = ask.items + 1; here.children = here.children.filter(child => child !== ask); for (const dir of trail) { dir.size -= size; dir.items -= items; } }
          else note = ` Could not delete ${ask.name}: permission denied`;
        }
        ask = undefined;
      } else if (key === 'q' || key === 'esc') return;
      else if (key === 'up' || key === 'k') at--;
      else if (key === 'down' || key === 'j') at++;
      else if (key === 'pageup') at -= space;
      else if (key === 'pagedown') at += space;
      else if (key === 'home') at = 0;
      else if (key === 'end') at = count - 1;
      else if (key === 'n') byName = true;
      else if (key === 's') byName = false;
      else if (key === '?') help = true;
      else if (key === 'd' && node) ask = node;
      else if (((key === 'left' || key === 'h') && up) || (['enter', 'right', 'l'].includes(key) && !node && up)) { const from = trail.pop()!; const parent = trail.at(-1)!; at = [...parent.children].sort((a, b) => (byName ? a.name.localeCompare(b.name) : b.size - a.size || a.name.localeCompare(b.name))).indexOf(from) + (trail.length > 1 ? 1 : 0); }
      else if (['enter', 'right', 'l'].includes(key) && node?.entry.kind === 'dir') { trail = [...trail, node]; at = 0; top = 0; }
    }
  });
};

/** Every letter of the query, in order; letters that touch or start a word score higher. Undefined means no match. */
export function fuzzy(line: string, query: string): { score: number; at: number[] } | undefined {
  const text = /[A-Z]/.test(query) ? line : line.toLowerCase(), all: number[] = [];
  let total = 0;
  for (const word of query.split(/\s+/).filter(Boolean)) {
    const exact = text.indexOf(word);
    if (exact >= 0) { total += word.length * 10 + (exact === 0 || /[\s/._-]/.test(text[exact - 1]!) ? 8 : 0); for (let i = 0; i < word.length; i++) all.push(exact + i); continue; }
    let from = 0, last = -2;
    for (const char of word) {
      const found = text.indexOf(char, from);
      if (found < 0) return undefined;
      total += found === last + 1 ? 5 : found === 0 || /[\s/._-]/.test(text[found - 1]!) ? 4 : 1;
      all.push(found); last = found; from = found + 1;
    }
  }
  return { score: total - line.length / 100, at: all };
}

export const fzf: Tool = async ctx => {
  const args = [...ctx.args];
  let multi = false, query = '', prompt = '> ', filter: string | undefined;
  while (args.length) {
    const [arg, given] = args.shift()!.split(/=(.*)/s) as [string, string | undefined];
    if (arg === '-m' || arg === '--multi') multi = true;
    else if (arg === '-q' || arg === '--query') query = given ?? args.shift() ?? '';
    else if (arg === '--prompt') prompt = given ?? args.shift() ?? '';
    else if (arg === '-f' || arg === '--filter') filter = given ?? args.shift() ?? '';
    else if (arg === '--height' || arg === '--layout') { if (given === undefined) args.shift(); } else if (!['--reverse', '--border', '-i'].includes(arg)) { ctx.stderr(`unknown option: ${arg}\nUsage: fzf [-m] [-q QUERY] [-f FILTER]\n`); return 2; }
  }
  const items = ctx.stdin ? ctx.stdin.replace(/\n$/, '').split('\n') : [...walk(ctx, '.')].filter(item => item.entry.kind === 'file').map(item => item.path);
  const matching = (words: string) => (words.trim() ? items.flatMap((line, index) => { const match = fuzzy(line, words); return match ? [{ line, index, ...match }] : []; }).sort((a, b) => b.score - a.score || a.index - b.index)
    : items.map((line, index) => ({ line, index, score: 0, at: [] as number[] })));
  if (filter !== undefined) { const found = matching(filter); for (const item of found) ctx.stdout(`${item.line}\n`); return found.length ? 0 : 1; }
  let picked: string[] | undefined;
  const code = await fullScreen(ctx, 'fzf', async (tty, draw) => {
    let at = 0, top = 0;
    const marked = new Set<number>();
    for (let rows = matching(query); !ctx.signal?.aborted;) {
      const space = Math.max(1, tty.rows - 3);
      at = Math.max(0, Math.min(at, rows.length - 1));
      top = Math.min(Math.max(top, at - space + 1), at);
      const lines = rows.slice(top, top + space).map((row, index) => {
        const chosen = index + top === at, hits = new Set(row.at);
        const text = [...row.line.slice(0, Math.max(0, tty.columns - 4))].map((char, column) => (hits.has(column) ? `\x1b[1;32m${char}\x1b[22;39m` : char)).join('');
        return `${chosen ? '\x1b[1;35m>' : ' '}${marked.has(row.index) ? '\x1b[1;35m*' : ' '}\x1b[0m${chosen ? '\x1b[48;5;237m' : ''}${text}`;
      });
      // The list grows upwards from the prompt, best match closest to it.
      draw([...Array<string>(Math.max(0, space - lines.length)).fill(''), ...lines.reverse(), paint(33, `  ${rows.length}/${items.length}${marked.size ? ` (${marked.size})` : ''}  ${paint(90, `type to search · ↑ ↓ choose · ${multi ? 'Tab mark · ' : ''}Enter pick · Esc cancel`)}`), `${paint('1;34', prompt)}${query}\x1b[7m `]);
      const key = await tty.readKey();
      if (key === null || key === 'esc') return;
      if (key === 'enter') { picked = marked.size ? items.filter((_, index) => marked.has(index)) : rows[at] ? [rows[at]!.line] : undefined; return; }
      if (key === 'up') at++;
      else if (key === 'down') at--;
      else if (key === 'pageup') at += space;
      else if (key === 'pagedown') at -= space;
      else if (key === 'tab') { const row = rows[at]; if (multi && row) { if (!marked.delete(row.index)) marked.add(row.index); at++; } }
      else {
        const before = query;
        if (key === 'backspace') query = [...query].slice(0, -1).join(''); else if (key === '\x15') query = ''; else if (key === '\x17') query = query.replace(/\S+\s*$/, ''); else if ([...key].length === 1 && key >= ' ') query += key;
        if (query !== before) { rows = matching(query); at = 0; top = 0; }
      }
    }
  });
  if (code) return code;
  if (!picked) return 130;
  ctx.stdout(`${picked.join('\n')}\n`);
  return 0;
};
