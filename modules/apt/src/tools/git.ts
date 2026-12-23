// The basics of git: init, status, add, commit, log, diff, and restore and rm to undo an add.
// Names of commits and files are real: the same content gives the same SHA-1 as git itself. Files in TuxOS hold
// text, so .git keeps objects as readable JSON where git would compress them.
import { compare, count, hunks } from './diff';
import { ignoreRules, join, makeDir, painter, stat, walk, writeFile, type Tool } from './shared';
import type { CommandContext } from '@tuxos/shell';

class Fatal extends Error { constructor(message: string, readonly code = 128) { super(message); } }
interface Item { mode: string; sha: string }
type Files = Map<string, Item>;
interface Stored { type: 'blob' | 'tree' | 'commit'; text: string }

export function sha1(bytes: Uint8Array): string {
  const size = Math.ceil((bytes.length + 9) / 64) * 64, data = new Uint8Array(size), view = new DataView(data.buffer);
  data.set(bytes); data[bytes.length] = 0x80;
  view.setUint32(size - 8, Math.floor(bytes.length / 2 ** 29)); view.setUint32(size - 4, (bytes.length * 8) >>> 0);
  const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0], w = new Int32Array(80);
  const turn = (value: number, by: number) => (value << by) | (value >>> (32 - by));
  for (let block = 0; block < size; block += 64) {
    for (let at = 0; at < 80; at++) w[at] = at < 16 ? view.getInt32(block + at * 4) : turn(w[at - 3]! ^ w[at - 8]! ^ w[at - 14]! ^ w[at - 16]!, 1);
    let [a, b, c, d, e] = state as [number, number, number, number, number];
    for (let at = 0; at < 80; at++) {
      const [mix, add] = at < 20 ? [(b & c) | (~b & d), 0x5a827999] : at < 40 ? [b ^ c ^ d, 0x6ed9eba1] : at < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      const next = (turn(a, 5) + mix + e + add + w[at]!) | 0;
      e = d; d = c; c = turn(b, 30); b = a; a = next;
    }
    [a, b, c, d, e].forEach((value, at) => { state[at] = (state[at]! + value) | 0; });
  }
  return state.map(value => (value >>> 0).toString(16).padStart(8, '0')).join('');
}
const encode = (text: string) => new TextEncoder().encode(text);
const joinBytes = (parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0)); let at = 0; for (const part of parts) { out.set(part, at); at += part.length; } return out; };
const hash = (type: string, body: Uint8Array) => sha1(joinBytes([encode(`${type} ${body.length}\0`), body]));
export const blobHash = (text: string) => hash('blob', encode(text));

/** Settings files look like: [user], then name = Ada. */
function parseConfig(text: string): Map<string, string> {
  const values = new Map<string, string>();
  let section = '';
  for (const line of text.split('\n')) {
    const head = /^\s*\[(\w+)\]/.exec(line), pair = /^\s*(\w+)\s*=\s*(.*?)\s*$/.exec(line);
    if (head) section = head[1]!.toLowerCase(); else if (pair && section) values.set(`${section}.${pair[1]!.toLowerCase()}`, pair[2]!.replace(/^"(.*)"$/, '$1'));
  }
  return values;
}
const writeConfig = (values: Map<string, string>) => [...new Set([...values.keys()].map(key => key.split('.')[0]!))].map(section => `[${section}]\n${[...values].filter(([key]) => key.startsWith(`${section}.`)).map(([key, value]) => `\t${key.slice(section.length + 1)} = ${value}\n`).join('')}`).join('');
const read = (ctx: CommandContext, path: string) => { const result = ctx.dispatch<string>('fs.read', { path }); return result.ok ? result.value : undefined; };

class Repository {
  readonly paint: ReturnType<typeof painter>;
  constructor(readonly ctx: CommandContext, readonly root: string) { this.paint = painter(ctx); }
  static find(ctx: CommandContext): Repository {
    for (let dir = ctx.resolve('.'); ; dir = dir.slice(0, dir.lastIndexOf('/')) || '/') {
      if (stat(ctx, join(dir, '.git'))?.kind === 'dir') return new Repository(ctx, dir);
      if (dir === '/') throw new Fatal('not a git repository (or any of the parent directories): .git');
    }
  }
  path(name: string) { return join(this.root, name); }
  inside(name: string) { return this.path(join('.git', name)); }
  get branch() { return read(this.ctx, this.inside('HEAD'))?.trim().replace(/^ref: refs\/heads\//, '') || 'main'; }
  get head() { return read(this.ctx, this.inside(`refs/heads/${this.branch}`))?.trim() || undefined; }

  store(type: Stored['type'], text: string, body = encode(text)): string {
    const sha = hash(type, body), dir = this.inside(`objects/${sha.slice(0, 2)}`), path = join(dir, sha.slice(2));
    if (!stat(this.ctx, path)) { makeDir(this.ctx, dir); writeFile(this.ctx, path, `${JSON.stringify({ type, text })}\n`); }
    return sha;
  }
  object(sha: string): string {
    try { return (JSON.parse(read(this.ctx, this.inside(`objects/${sha.slice(0, 2)}/${sha.slice(2)}`))!) as Stored).text; } catch { throw new Fatal(`bad object ${sha}`); }
  }
  index(): Files {
    const text = read(this.ctx, this.inside('index'));
    try { return new Map(Object.entries(text ? JSON.parse(text) as Record<string, Item> : {})); } catch { throw new Fatal('index file corrupt'); }
  }
  saveIndex(files: Files) { writeFile(this.ctx, this.inside('index'), `${JSON.stringify(Object.fromEntries([...files].sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`); }

  writeTree(files: Files): string {
    const folders = new Map<string, Files>(), rows: { name: string; mode: string; sha: string; tree: boolean }[] = [];
    for (const [path, item] of files) {
      const cut = path.indexOf('/');
      if (cut < 0) { rows.push({ name: path, ...item, tree: false }); continue; }
      const folder = path.slice(0, cut);
      if (!folders.has(folder)) folders.set(folder, new Map());
      folders.get(folder)!.set(path.slice(cut + 1), item);
    }
    for (const [name, inner] of folders) rows.push({ name, mode: '40000', sha: this.writeTree(inner), tree: true });
    // Git sorts by bytes, with a slash after folder names.
    const key = (row: { name: string; tree: boolean }) => (row.tree ? `${row.name}/` : row.name);
    rows.sort((a, b) => { const x = encode(key(a)), y = encode(key(b)); for (let at = 0; at < Math.min(x.length, y.length); at++) if (x[at] !== y[at]) return x[at]! - y[at]!; return x.length - y.length; });
    return this.store('tree', rows.map(row => `${row.mode.padStart(6, '0')} ${row.tree ? 'tree' : 'blob'} ${row.sha}\t${row.name}\n`).join(''),
      joinBytes(rows.flatMap(row => [encode(`${row.mode} ${row.name}\0`), Uint8Array.from(row.sha.match(/../g)!, pair => parseInt(pair, 16))])));
  }
  readTree(sha: string, prefix = '', files: Files = new Map()): Files {
    for (const row of this.object(sha).split('\n').filter(Boolean)) {
      const [about = '', name = ''] = row.split(/\t(.*)/s), [mode = '', type, item = ''] = about.split(' ');
      if (type === 'tree') this.readTree(item, `${prefix}${name}/`, files); else files.set(prefix + name, { mode, sha: item });
    }
    return files;
  }
  commit(sha: string) {
    const text = this.object(sha), cut = text.indexOf('\n\n'), head = text.slice(0, cut);
    const field = (name: string) => new RegExp(`^${name} (.*)$`, 'm').exec(head)?.[1];
    const [, author = '', time = '0', zone = '+0000'] = /^(.*) (\d+) ([-+]\d{4})$/.exec(field('author') ?? '') ?? [];
    return { sha, tree: field('tree')!, parent: field('parent'), author, time: Number(time), zone, message: text.slice(cut + 2) };
  }
  committed(): Files { const { head } = this; return head ? this.readTree(this.commit(head).tree) : new Map(); }
  file(path: string): (Item & { text: string }) | undefined {
    const info = stat(this.ctx, this.path(path));
    if (info?.kind !== 'file') return undefined;
    const text = read(this.ctx, this.path(path));
    if (text === undefined) throw new Fatal(`could not open '${path}' for reading: Permission denied`);
    return { mode: info.mode & 0o100 ? '100755' : '100644', sha: blobHash(text), text };
  }
  /** Files that aren't tracked and aren't ignored. */
  untracked(index: Files): string[] {
    const base = this.root === '/' ? 1 : this.root.length + 1;
    return [...walk(this.ctx, this.root, { hidden: true, skip: '.git' })].filter(({ path, entry }) => entry.kind === 'file' && !index.has(path.slice(base))).map(({ path }) => path.slice(base));
  }
  ignored(path: string): boolean {
    const parts = path.split('/');
    let ignored = false;
    for (let depth = 0; depth < parts.length; depth++) {
      const text = read(this.ctx, join(this.path(parts.slice(0, depth).join('/')).replace(/(.)\/$/, '$1'), '.gitignore'));
      if (!text) continue;
      const test = ignoreRules(text), rest = parts.slice(depth);
      if (rest.some((_, at) => test(rest.slice(0, at + 1).join('/'), at < rest.length - 1 || stat(this.ctx, this.path(path))?.kind === 'dir'))) ignored = true;
    }
    return ignored;
  }
  /** A path as typed, relative to the top of the repository; '' is the top itself. */
  inner(typed: string): string {
    const full = this.ctx.resolve(typed);
    if (full === this.root) return '';
    if (!full.startsWith(this.root === '/' ? '/' : `${this.root}/`)) throw new Fatal(`${typed}: '${typed}' is outside repository at '${this.root}'`);
    return full.slice(this.root === '/' ? 1 : this.root.length + 1);
  }
  /** The other way round: how to write a repository path from the current folder. */
  shown(path: string): string {
    const here = this.inner('.').split('/').filter(Boolean), parts = path.split('/');
    let shared = 0;
    while (shared < here.length && shared < parts.length - 1 && here[shared] === parts[shared]) shared++;
    return '../'.repeat(here.length - shared) + parts.slice(shared).join('/');
  }
  config(): Map<string, string> { return new Map([...parseConfig(read(this.ctx, globalPath(this.ctx)) ?? ''), ...parseConfig(read(this.ctx, this.inside('config')) ?? '')]); }

  changes() {
    const index = this.index(), head = this.committed(), staged: [string, string][] = [], unstaged: [string, string][] = [];
    for (const path of [...new Set([...index.keys(), ...head.keys()])].sort()) {
      const now = index.get(path), before = head.get(path);
      if (!before) staged.push(['A', path]); else if (!now) staged.push(['D', path]); else if (now.sha !== before.sha || now.mode !== before.mode) staged.push(['M', path]);
    }
    for (const [path, item] of index) { const file = this.file(path); if (!file) unstaged.push(['D', path]); else if (file.sha !== item.sha || file.mode !== item.mode) unstaged.push(['M', path]); }
    const tracked = [...index.keys()];
    const untracked = [...new Set(this.untracked(index).map(path => {
      // A folder with nothing tracked in it is listed once, as the folder.
      const parts = path.split('/');
      for (let depth = 1; depth < parts.length; depth++) { const folder = `${parts.slice(0, depth).join('/')}/`; if (!tracked.some(name => name.startsWith(folder))) return folder; }
      return path;
    }))].sort();
    return { index, staged, unstaged: unstaged.sort(([, a], [, b]) => (a < b ? -1 : 1)), untracked };
  }
}
const globalPath = (ctx: CommandContext) => join(ctx.shell.env.HOME ?? `/home/${ctx.user}`, '.gitconfig');

function init(ctx: CommandContext, args: string[]): number {
  const quiet = args.includes('-q'), branchAt = args.findIndex(arg => arg === '-b' || arg === '--initial-branch');
  const branch = (branchAt >= 0 ? args[branchAt + 1] : parseConfig(read(ctx, globalPath(ctx)) ?? '').get('init.defaultbranch')) ?? 'main';
  const [target = '.'] = args.filter((arg, at) => !arg.startsWith('-') && (branchAt < 0 || at !== branchAt + 1));
  if (!/^[\w][\w./-]*$/.test(branch)) throw new Fatal(`invalid initial branch name: '${branch}'`);
  makeDir(ctx, target);
  const root = ctx.resolve(target), git = join(root, '.git'), again = Boolean(stat(ctx, git));
  if (!again) {
    for (const dir of ['objects', 'refs/heads', 'refs/tags']) makeDir(ctx, join(git, dir));
    writeFile(ctx, join(git, 'HEAD'), `ref: refs/heads/${branch}\n`);
    writeFile(ctx, join(git, 'config'), '[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = false\n');
  }
  if (!quiet) ctx.stdout(`${again ? 'Reinitialized existing' : 'Initialized empty'} Git repository in ${git}/\n`);
  return 0;
}

const WORDS: Record<string, string> = { A: 'new file:   ', M: 'modified:   ', D: 'deleted:    ' };
function status(repo: Repository, args: string[]): number {
  const { ctx, paint } = repo, { index, staged, unstaged, untracked } = repo.changes();
  if (args.some(arg => ['-s', '--short', '--porcelain'].includes(arg))) {
    const marks = new Map<string, [string, string]>();
    for (const [kind, path] of staged) marks.set(path, [kind, ' ']);
    for (const [kind, path] of unstaged) marks.set(path, [marks.get(path)?.[0] ?? ' ', kind]);
    for (const [path, [left, right]] of [...marks].sort(([a], [b]) => (a < b ? -1 : 1))) ctx.stdout(`${paint(32, left)}${paint(31, right)} ${repo.shown(path)}\n`);
    for (const path of untracked) ctx.stdout(`${paint(31, '??')} ${repo.shown(path)}\n`);
    return 0;
  }
  const fresh = !repo.head;
  let out = `On branch ${repo.branch}\n${fresh ? '\nNo commits yet\n' : ''}`;
  const section = (title: string, hints: string[], lines: string[], colour: number) => { if (lines.length) out += `${out.endsWith('\n\n') || (!fresh && out.split('\n').length === 2) ? '' : '\n'}${title}\n${hints.map(hint => `  (${hint})\n`).join('')}${lines.map(line => `\t${paint(colour, line)}\n`).join('')}`; };
  section('Changes to be committed:', [fresh ? 'use "git rm --cached <file>..." to unstage' : 'use "git restore --staged <file>..." to unstage'], staged.map(([kind, path]) => WORDS[kind] + repo.shown(path)), 32);
  section('Changes not staged for commit:', [unstaged.some(([kind]) => kind === 'D') ? 'use "git add/rm <file>..." to update what will be committed' : 'use "git add <file>..." to update what will be committed', 'use "git restore <file>..." to discard changes in working directory'], unstaged.map(([kind, path]) => WORDS[kind] + repo.shown(path)), 31);
  section('Untracked files:', ['use "git add <file>..." to include in what will be committed'], untracked.map(path => repo.shown(path)), 31);
  if (!staged.length) {
    if (unstaged.length) out += '\nno changes added to commit (use "git add" and/or "git commit -a")\n';
    else if (untracked.length) out += '\nnothing added to commit but untracked files present (use "git add" to track)\n';
    else out += fresh && !index.size ? '\nnothing to commit (create/copy files and use "git add" to track)\n' : 'nothing to commit, working tree clean\n';
  } else out += '\n';
  ctx.stdout(out);
  return 0;
}

function add(repo: Repository, args: string[]): number {
  const { ctx } = repo, everything = args.some(arg => ['-A', '--all'].includes(arg)), force = args.some(arg => ['-f', '--force'].includes(arg)), verbose = args.some(arg => ['-v', '--verbose'].includes(arg));
  const paths = args.filter(arg => !arg.startsWith('-'));
  if (!paths.length && !everything) { ctx.stderr("Nothing specified, nothing added.\nhint: Maybe you wanted to say 'git add .'?\n"); return 0; }
  const index = repo.index(), loose = repo.untracked(index), refused: string[] = [];
  const chosen = new Set<string>();
  for (const typed of paths.length ? paths : [repo.root]) {
    const path = repo.inner(typed), under = (name: string) => !path || name === path || name.startsWith(`${path}/`);
    const found = [...index.keys(), ...loose].filter(under);
    found.forEach(name => chosen.add(name));
    if (found.length || !path) continue;
    const info = stat(ctx, repo.path(path));
    if (!info) throw new Fatal(`pathspec '${typed}' did not match any files`);
    if (!repo.ignored(path)) continue;
    if (!force) { refused.push(typed); continue; }
    if (info.kind === 'file') chosen.add(path); else for (const item of walk(ctx, repo.path(path), { hidden: true, ignored: true, skip: '.git' })) if (item.entry.kind === 'file') chosen.add(repo.inner(item.path));
  }
  for (const path of [...chosen].sort()) {
    const file = repo.file(path), old = index.get(path);
    if (!file) { if (index.delete(path) && verbose) ctx.stdout(`remove '${path}'\n`); continue; }
    if (old?.sha === file.sha && old.mode === file.mode) continue;
    index.set(path, { mode: file.mode, sha: repo.store('blob', file.text) });
    if (verbose) ctx.stdout(`add '${path}'\n`);
  }
  repo.saveIndex(index);
  if (refused.length) { ctx.stderr(`The following paths are ignored by one of your .gitignore files:\n${refused.join('\n')}\nhint: Use -f if you really want to add them.\n`); return 1; }
  return 0;
}

const stats = (files: number, added: number, removed: number) => ` ${files} file${files === 1 ? '' : 's'} changed${added || !removed ? `, ${added} insertion${added === 1 ? '' : 's'}(+)` : ''}${removed || !added ? `, ${removed} deletion${removed === 1 ? '' : 's'}(-)` : ''}`;

async function commit(repo: Repository, args: string[]): Promise<number> {
  const { ctx } = repo, messages: string[] = [];
  let all = false, quiet = false, empty = false;
  for (const queue = [...args]; queue.length;) {
    const arg = queue.shift()!;
    const long = /^--message=(.*)$/s.exec(arg), short = /^-([aq]*)m(.*)$/s.exec(arg);
    if (long) messages.push(long[1]!);
    else if (arg === '--message' || short) {
      if (short?.[1]!.includes('a')) all = true;
      if (short?.[1]!.includes('q')) quiet = true;
      const text = short?.[2] || queue.shift();
      if (text === undefined) { ctx.stderr("error: switch `m' requires a value\n"); return 129; }
      messages.push(text);
    } else if (arg === '-a' || arg === '--all') all = true; else if (arg === '-q' || arg === '--quiet') quiet = true; else if (arg === '--allow-empty') empty = true;
    else throw new Fatal(arg.startsWith('-') ? `the option ${arg} isn't part of the practice git. It has -m, -a, -q and --allow-empty.` : `committing single files isn't part of the practice git. Use git add ${arg} first.`, 129);
  }
  if (all) { const index = repo.index(); if (index.size) for (const path of [...index.keys()]) { const file = repo.file(path); if (file) index.set(path, { mode: file.mode, sha: repo.store('blob', file.text) }); else index.delete(path); } repo.saveIndex(index); }
  const { index, staged } = repo.changes();
  if (!staged.length && !empty) { status(repo, []); return 1; }
  const config = repo.config(), name = config.get('user.name'), email = config.get('user.email');
  if (!name || !email) {
    ctx.stderr(`Author identity unknown\n\n*** Please tell me who you are.\n\nRun\n\n  git config --global user.email "you@example.com"\n  git config --global user.name "Your Name"\n\nto set your account's default identity.\nOmit --global to set the identity only in this repository.\n\n(This stays in your practice files; any name and address will do.)\n`);
    throw new Fatal(email ? 'empty ident name not allowed' : `unable to auto-detect email address (got '${ctx.user}@${ctx.kernel.getState().hostname}.(none)')`);
  }
  let message = messages.join('\n\n');
  if (!messages.length) {
    if (!ctx.editFile) throw new Fatal('no editor here; use git commit -m "message"');
    const path = repo.inside('COMMIT_EDITMSG');
    const template = `\n# Please enter the commit message for your changes. Lines starting\n# with '#' will be ignored, and an empty message aborts the commit.\n#\n# On branch ${repo.branch}\n# Changes to be committed:\n${staged.map(([kind, file]) => `#\t${WORDS[kind]}${file}\n`).join('')}#\n`;
    await ctx.editFile({ mode: 'nano', path, content: template, ...(ctx.signal ? { signal: ctx.signal } : {}), save: content => { message = content.split('\n').filter(line => !line.startsWith('#')).join('\n'); try { writeFile(ctx, path, content); return { ok: true }; } catch (error) { return { ok: false, error: (error as Error).message }; } } });
    if (ctx.signal?.aborted) return 130;
  }
  message = message.split('\n').map(line => line.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, '');
  if (!message) { ctx.stderr('Aborting commit due to empty commit message.\n'); return 1; }
  const now = new Date(), offset = -now.getTimezoneOffset(), two = (value: number) => String(value).padStart(2, '0');
  const who = `${name} <${email}> ${Math.floor(now.getTime() / 1000)} ${offset < 0 ? '-' : '+'}${two(Math.floor(Math.abs(offset) / 60))}${two(Math.abs(offset) % 60)}`;
  const parent = repo.head, before = repo.committed();
  const sha = repo.store('commit', `tree ${repo.writeTree(index)}\n${parent ? `parent ${parent}\n` : ''}author ${who}\ncommitter ${who}\n\n${message}\n`);
  const ref = repo.inside(`refs/heads/${repo.branch}`);
  makeDir(ctx, ref.slice(0, ref.lastIndexOf('/')));
  writeFile(ctx, ref, `${sha}\n`);
  if (quiet) return 0;
  let added = 0, removed = 0;
  for (const [, path] of staged) { const total = count(compare(before.has(path) ? repo.object(before.get(path)!.sha) : '', index.has(path) ? repo.object(index.get(path)!.sha) : '')); added += total.added; removed += total.removed; }
  ctx.stdout(`[${repo.branch}${parent ? '' : ' (root-commit)'} ${sha.slice(0, 7)}] ${message.split('\n\n')[0]!.replace(/\n/g, ' ')}\n${staged.length ? `${stats(staged.length, added, removed)}\n` : ''}${staged.flatMap(([kind, path]) => (kind === 'A' ? [` create mode ${index.get(path)!.mode} ${path}\n`] : kind === 'D' ? [` delete mode ${before.get(path)!.mode} ${path}\n`] : index.get(path)!.mode !== before.get(path)!.mode ? [` mode change ${before.get(path)!.mode} => ${index.get(path)!.mode} ${path}\n`] : [])).join('')}`);
  return 0;
}

function log(repo: Repository, args: string[]): number {
  const { ctx, paint } = repo;
  let limit = Infinity, oneline = false;
  for (let at = 0; at < args.length; at++) {
    const arg = args[at]!, given = /^-(?:n=?)?(\d+)$/.exec(arg) ?? /^--max-count=(\d+)$/.exec(arg);
    if (given) limit = Number(given[1]); else if (arg === '-n') limit = Number(args[++at]) || 0; else if (arg === '--oneline') oneline = true;
    else if (!['--graph', '--decorate', '--all'].includes(arg)) throw new Fatal(`${arg} isn't part of the practice git. git log has --oneline and -n NUMBER.`, 129);
  }
  let next = repo.head;
  if (!next) throw new Fatal(`your current branch '${repo.branch}' does not have any commits yet`);
  const newest = next;
  for (let shown = 0; next && shown < limit; shown++) {
    const { sha, parent, author, time, zone, message } = repo.commit(next);
    const label = sha === newest && ctx.stdoutIsTerminal ? ` ${paint(33, '(')}${paint('1;36', 'HEAD -> ')}${paint('1;32', repo.branch)}${paint(33, ')')}` : '';
    if (oneline) ctx.stdout(`${paint(33, sha.slice(0, 7))}${label} ${message.trimEnd().split('\n\n')[0]!.replace(/\n/g, ' ')}\n`);
    else {
      const local = new Date((time + (Number(zone.slice(0, 3)) * 60 + Number(zone[0] + zone.slice(3))) * 60) * 1000).toUTCString();
      const [, day, date, month, year, clock] = /^(\w+), (\d+) (\w+) (\d+) (\S+)/.exec(local)!;
      ctx.stdout(`${shown ? '\n' : ''}${paint(33, `commit ${sha}`)}${label}\nAuthor: ${author}\nDate:   ${day} ${month} ${Number(date)} ${clock} ${year} ${zone}\n\n${message.trimEnd().split('\n').map(line => (line ? `    ${line}` : '    ')).join('\n')}\n`);
    }
    next = parent;
  }
  return 0;
}

function diff(repo: Repository, args: string[]): number {
  const { ctx, paint } = repo, staged = args.some(arg => ['--staged', '--cached'].includes(arg)), summary = args.includes('--stat'), names = args.includes('--name-only');
  const bad = args.find(arg => arg.startsWith('-') && !['--staged', '--cached', '--stat', '--name-only', '--'].includes(arg));
  if (bad) throw new Fatal(`${bad} isn't part of the practice git. git diff has --staged, --stat and --name-only.`, 129);
  const paths = args.filter(arg => !arg.startsWith('-')), index = repo.index(), head = staged ? repo.committed() : index;
  const wanted = paths.map(typed => {
    const path = repo.inner(typed);
    if (path && ![...index.keys(), ...head.keys()].some(name => name === path || name.startsWith(`${path}/`)) && !stat(ctx, repo.path(path))) throw new Fatal(`ambiguous argument '${typed}': unknown revision or path not in the working tree.\nComparing two commits isn't part of the practice git; git diff compares your files with what you added.`);
    return path;
  });
  const rows: { path: string; added: number; removed: number }[] = [];
  for (const path of [...new Set([...head.keys(), ...index.keys()])].sort()) {
    if (wanted.length && !wanted.some(want => !want || path === want || path.startsWith(`${want}/`))) continue;
    const before = head.get(path), after = staged ? index.get(path) : repo.file(path);
    if (before?.sha === after?.sha && before?.mode === after?.mode) continue;
    if (names) { ctx.stdout(`${path}\n`); continue; }
    const changes = compare(before ? repo.object(before.sha) : '', after ? 'text' in after ? (after as { text: string }).text : repo.object(after.sha) : '');
    if (summary) { rows.push({ path, ...count(changes) }); continue; }
    const same = before && after && before.mode === after.mode ? ` ${before.mode}` : '';
    ctx.stdout([`diff --git a/${path} b/${path}`, ...(!before ? [`new file mode ${after!.mode}`] : !after ? [`deleted file mode ${before.mode}`] : same ? [] : [`old mode ${before.mode}`, `new mode ${after.mode}`]),
      ...(before?.sha === after?.sha ? [] : [`index ${(before?.sha ?? '0'.repeat(40)).slice(0, 7)}..${(after?.sha ?? '0'.repeat(40)).slice(0, 7)}${same}`, ...(changes.length ? [`--- ${before ? `a/${path}` : '/dev/null'}`, `+++ ${after ? `b/${path}` : '/dev/null'}`] : [])])].map(line => `${paint(1, line)}\n`).join('') + hunks(changes, paint));
  }
  if (summary && rows.length) {
    const wide = Math.max(...rows.map(row => row.path.length)), most = Math.max(...rows.map(row => row.added + row.removed)), scale = Math.min(1, 40 / Math.max(1, most)), digits = String(most).length;
    for (const row of rows) ctx.stdout(` ${row.path.padEnd(wide)} | ${String(row.added + row.removed).padStart(digits)} ${paint(32, '+'.repeat(Math.ceil(row.added * scale)))}${paint(31, '-'.repeat(Math.ceil(row.removed * scale)))}`.trimEnd() + '\n');
    ctx.stdout(`${stats(rows.length, rows.reduce((sum, row) => sum + row.added, 0), rows.reduce((sum, row) => sum + row.removed, 0))}\n`);
  }
  return 0;
}

/** Undoes changes: from what was added, or with --staged takes files back out of the next commit. */
function restore(repo: Repository, args: string[]): number {
  const { ctx } = repo, staged = args.some(arg => ['--staged', '-S'].includes(arg)), bad = args.find(arg => arg.startsWith('-') && !['--staged', '-S', '--'].includes(arg)), paths = args.filter(arg => !arg.startsWith('-'));
  if (bad) throw new Fatal(`${bad} isn't part of the practice git. git restore has --staged.`, 129);
  if (!paths.length) throw new Fatal('you must specify path(s) to restore');
  const index = repo.index(), source = staged ? repo.committed() : index;
  for (const typed of paths) {
    const path = repo.inner(typed), names = [...new Set([...source.keys(), ...(staged ? index.keys() : [])])].filter(name => !path || name === path || name.startsWith(`${path}/`));
    if (!names.length) { ctx.stderr(`error: pathspec '${typed}' did not match any file(s) known to git\n`); return 1; }
    for (const name of names) {
      const item = source.get(name);
      if (staged) { if (item) index.set(name, item); else index.delete(name); continue; }
      const file = repo.file(name);
      if (file?.sha === item!.sha && file.mode === item!.mode) continue;
      if (name.includes('/')) makeDir(ctx, repo.path(name.slice(0, name.lastIndexOf('/'))));
      writeFile(ctx, repo.path(name), repo.object(item!.sha));
      if ((file?.mode ?? '100644') !== item!.mode) ctx.dispatch('fs.chmod', { path: repo.path(name), mode: item!.mode === '100755' ? 0o755 : 0o644 });
    }
  }
  if (staged) repo.saveIndex(index);
  return 0;
}

function remove(repo: Repository, args: string[]): number {
  const { ctx } = repo, cached = args.includes('--cached'), recursive = args.some(arg => ['-r', '-rf'].includes(arg)), force = args.some(arg => ['-f', '-rf', '--force'].includes(arg)), paths = args.filter(arg => !arg.startsWith('-'));
  if (!paths.length) throw new Fatal('No pathspec was given. Which files should I remove?');
  const index = repo.index(), head = repo.committed(), gone: string[] = [];
  for (const typed of paths) {
    const path = repo.inner(typed), names = [...index.keys()].filter(name => !path || name === path || name.startsWith(`${path}/`));
    if (!names.length) throw new Fatal(`pathspec '${typed}' did not match any files`);
    if (!recursive && !index.has(path)) throw new Fatal(`not removing '${typed}' recursively without -r`);
    gone.push(...names);
  }
  if (!cached && !force) for (const name of gone) { const file = repo.file(name), item = index.get(name)!; if (file && (file.sha !== item.sha || head.get(name)?.sha !== item.sha)) { ctx.stderr(`error: the following file has changes that are not committed:\n    ${name}\n(use --cached to keep the file, or -f to force removal)\n`); return 1; } }
  for (const name of gone) {
    if (!cached && stat(ctx, repo.path(name))) { const result = ctx.dispatch('fs.remove', { path: repo.path(name) }); if (!result.ok) throw new Fatal(`git rm: '${name}': Permission denied`); }
    index.delete(name); ctx.stdout(`rm '${name}'\n`);
  }
  repo.saveIndex(index);
  return 0;
}

function configure(ctx: CommandContext, args: string[]): number {
  const everywhere = args.includes('--global'), [key, value, ...extra] = args.filter(arg => !['--global', '--local', '--get', '--list', '-l', '--unset'].includes(arg));
  if (args.includes('--list') || args.includes('-l')) {
    const values = everywhere ? parseConfig(read(ctx, globalPath(ctx)) ?? '') : (() => { try { return Repository.find(ctx).config(); } catch { return parseConfig(read(ctx, globalPath(ctx)) ?? ''); } })();
    for (const [name, text] of values) ctx.stdout(`${name}=${text}\n`);
    return 0;
  }
  if (!key || extra.length) { ctx.stderr('usage: git config [--global] NAME [VALUE]\nFor example: git config --global user.name "Ada Lovelace"\n'); return 129; }
  if (!/^\w+\.\w+$/.test(key)) { ctx.stderr(`error: key does not contain a section: ${key}\n`); return 1; }
  const name = key.toLowerCase();
  if (value === undefined && !args.includes('--unset')) {
    const found = everywhere ? parseConfig(read(ctx, globalPath(ctx)) ?? '').get(name) : (() => { try { return Repository.find(ctx).config().get(name); } catch { return parseConfig(read(ctx, globalPath(ctx)) ?? '').get(name); } })();
    if (found === undefined) return 1;
    ctx.stdout(`${found}\n`);
    return 0;
  }
  const path = everywhere ? globalPath(ctx) : Repository.find(ctx).inside('config'), values = parseConfig(read(ctx, path) ?? '');
  if (value === undefined) values.delete(name); else values.set(name, value.replace(/\n/g, ' '));
  writeFile(ctx, path, writeConfig(values));
  return 0;
}

const HELP = `usage: git COMMAND [ARGUMENTS]

This is the practice git in TuxOS. It has the everyday basics:

   init       Start keeping history in a folder
   status     Show what changed
   add        Choose changes for the next commit
   commit     Save the chosen changes, with a message
   log        Show the history
   diff       Show changes line by line
   restore    Undo changes, or an add with --staged
   rm         Delete a file and stop tracking it
   config     Set your name and email address

Try: git init, then git status.
`;
const LATER = 'am apply archive bisect blame branch bundle checkout cherry-pick clean clone describe fetch format-patch gc grep merge mv notes pull push range-diff rebase reflog remote reset revert shortlog show sparse-checkout stash submodule switch tag worktree cat-file ls-files rev-parse'.split(' ');

/** How many letters to add, drop or change to turn one word into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i++) row = row.reduce<number[]>((next, above, j) => [...next, j ? Math.min(above + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)) : i], []);
  return row[b.length]!;
}

export const git: Tool = async ctx => {
  const [command, ...args] = ctx.args;
  if (!command || ['help', '--help', '-h'].includes(command)) { ctx.stdout(HELP); return command ? 0 : 1; }
  if (command === '--version' || command === 'version') { ctx.stdout('git version 2.43.0\n'); return 0; }
  try {
    if (args.includes('--help')) { ctx.stdout(HELP); return 0; }
    if (command === 'init') return init(ctx, args);
    if (command === 'config') return configure(ctx, args);
    const known: Record<string, (repo: Repository, args: string[]) => number | Promise<number>> = { status, add, commit, log, diff, restore, rm: remove };
    if (Object.hasOwn(known, command)) return await known[command]!(Repository.find(ctx), args);
    if (LATER.includes(command)) {
      const online = ['clone', 'fetch', 'pull', 'push', 'remote', 'submodule'].includes(command);
      ctx.stderr(`git: '${command}' isn't part of the practice git. Run git help to see what is.\n${online ? '' : 'Linux Lab, the real Linux computer in TuxOS, can run all of it: there, type sudo apt install git\n'}`);
      return 1;
    }
    const close = Object.keys(known).concat('init', 'config').map(name => ({ name, off: distance(command, name) })).filter(({ off }) => off <= 2).sort((x, y) => x.off - y.off)[0]?.name;
    ctx.stderr(`git: '${command}' is not a git command. See 'git --help'.\n${close ? `\nThe most similar command is\n\t${close}\n` : ''}`);
    return 1;
  } catch (error) {
    ctx.stderr(`fatal: ${error instanceof Error ? error.message : String(error)}\n`);
    return error instanceof Fatal ? error.code : 128;
  }
};
