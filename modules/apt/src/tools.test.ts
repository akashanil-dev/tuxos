import { createLocalSystem, type SystemClient, type TerminalSession } from '@tuxos/system';
import type { Tty } from '@tuxos/shell';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CATALOG } from './catalog';
import { PACKAGE_COMMANDS } from './commands';
import { apt } from './index';
import { PROGRAMS } from './programs';
import { Calculator } from './tools/bc';
import { futureFont, letters, standardFont } from './tools/font';
import { bestPlace, PIECES, worstPiece } from './tools/games';
import { blobHash } from './tools/git';
import { fuzzy } from './tools/pickers';
import { pages } from './tools/tldr';
import { ignoreRules } from './tools/shared';

async function boot(...packages: string[]): Promise<{ system: SystemClient; sh: TerminalSession; put: (name: string, content: string) => Promise<unknown> }> {
  const saved = new Map<string, string>();
  const system = createLocalSystem({
    storage: { get: async key => saved.get(key) ?? null, set: async (key, value) => { saved.set(key, value); }, remove: async key => { saved.delete(key); } },
    modules: [{ manifest: apt.manifest, load: async () => apt }],
  });
  await system.boot('ada');
  const sh = await system.createTerminal();
  await sh.run('sudo apt update');
  if (packages.length) expect((await sh.run(`sudo apt install -y ${packages.join(' ')}`)).code).toBe(0);
  return { system, sh, put: (name, content) => system.dispatch('fs.write', { path: `/home/ada/${name}`, content }) };
}

/** A terminal that presses the given keys, then waits like a person who has walked away. */
function screen(keys: string[], columns = 100, rows = 30) {
  const drawn: string[] = [], abort = new AbortController();
  const tty: Tty = {
    columns, rows, write: text => { drawn.push(text); },
    readKey: timeout => {
      if (keys.length) return Promise.resolve(keys.shift()!);
      if (timeout === undefined) { abort.abort(); return Promise.resolve(null); }
      return new Promise(resolve => setTimeout(() => resolve(null), Math.min(timeout, 5)));
    },
  };
  return { io: { tty, terminal: { columns, rows }, stdoutIsTerminal: true, signal: abort.signal }, abort, text: () => drawn.join('').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ''), raw: () => drawn.join('') };
}
afterEach(() => { vi.useRealTimers(); });

describe('package programs', () => {
  it('has a program and a declared command for everything the catalogue installs', () => {
    const commands = CATALOG.flatMap(pkg => pkg.commands).sort();
    expect([...PACKAGE_COMMANDS].sort()).toEqual(commands);
    expect(Object.keys(PROGRAMS).sort()).toEqual(commands);
    const names = new Set(CATALOG.map(pkg => pkg.name));
    expect(CATALOG.flatMap(pkg => pkg.depends).filter(name => !names.has(name) && !['libc6', 'perl'].includes(name))).toEqual([]);
  });

  it('installs, runs and removes a program, and says how to get it back', async () => {
    const { sh } = await boot('figlet');
    expect((await sh.run('figlet Hello')).stdout).toBe([
      ' _   _      _ _       ', '| | | | ___| | | ___  ', '| |_| |/ _ \\ | |/ _ \\ ', '|  _  |  __/ | | (_) |', '|_| |_|\\___|_|_|\\___/ ', '                      ', ''].join('\n'));
    await sh.run('sudo apt remove -y figlet');
    expect(await sh.run('figlet Hello')).toMatchObject({ code: 127, stderr: expect.stringContaining('sudo apt install figlet') });
  });

  it('draws every letter with straight edges', () => {
    for (const font of [standardFont(), futureFont()]) for (const [char, glyph] of font) expect(new Set(glyph.map(row => [...row].length)).size, char).toBe(1);
    expect(letters('gy', standardFont()).at(-1)).toContain('|___/');
  });

  it('frames and scrambles piped text', async () => {
    const { sh } = await boot('boxes', 'bsdgames');
    expect((await sh.run('echo Hi | boxes')).stdout).toBe('+----+\n| Hi |\n+----+\n');
    expect((await sh.run('echo Hello quick apple | pig')).stdout).toBe('Ellohay ickquay appleway\n');
    expect((await sh.run('echo Hello | rot13 | rot13')).stdout).toBe('Hello\n');
    expect((await sh.run('morse sos')).stdout).toBe('... --- ...\n');
  });
});

describe('everyday tools', () => {
  it.each([
    ['7*6', '42\n'], ['10/3', '3\n'], ['scale=4; 10/3', '3.3333\n'], ['-2^2', '4\n'], ['2^3^2', '512\n'], ['0.1+0.2', '.3\n'], ['1.5*1.5', '2.2\n'], ['scale=2; 10%3', '.01\n'],
    ['x=5; x+=2; x', '7\n'], ['2^100', '1267650600228229401496703205376\n'], ['1/8; .+1', '0\n1\n'], ['5 > 3', '1\n'],
  ])('bc works out %s', (sum, answer) => { expect(new Calculator().run(sum)).toBe(answer); });

  it('bc -l knows its functions', () => {
    const run = (sum: string) => new Calculator(true).run(sum);
    expect(run('4*a(1)')).toBe('3.14159265358979323844\n');
    expect(run('e(1)')).toBe('2.71828182845904523536\n');
    expect(run('l(2)')).toBe('.69314718055994530941\n');
    expect(run('s(1)')).toBe('.84147098480789650665\n');
  });

  it('bc reports mistakes and carries on', async () => {
    const { sh, put } = await boot('bc');
    await put('sums', '1/0\n5+\n6*7\n');
    expect(await sh.run('cat sums | bc')).toMatchObject({ stdout: '42\n', stderr: expect.stringMatching(/Divide by zero[\s\S]*syntax error/) });
  });

  it('searches text and names, skipping hidden and ignored files', async () => {
    const { sh, put } = await boot('ripgrep', 'fd-find');
    await sh.run('mkdir -p w/src w/.hid w/.git; cd w');
    for (const [name, text] of [['w/a.txt', 'Hello\nhello again\n'], ['w/src/m.ts', '// hello\n'], ['w/.hid/h.txt', 'hello\n'], ['w/.gitignore', '*.log\n'], ['w/z.log', 'hello\n']]) await put(name!, text!);
    expect((await sh.run('rg hello')).stdout).toBe('a.txt:hello again\nsrc/m.ts:// hello\n');
    expect((await sh.run('rg -in hello a.txt')).stdout).toBe('1:Hello\n2:hello again\n');
    expect((await sh.run('rg -l -g "*.ts" hello')).stdout).toBe('src/m.ts\n');
    expect((await sh.run('cat a.txt | rg again')).stdout).toBe('hello again\n');
    expect((await sh.run('rg nothing')).code).toBe(1);
    expect((await sh.run('rg "("')).code).toBe(2);
    expect((await sh.run('fdfind -e txt')).stdout).toBe('a.txt\n');
    expect((await sh.run('fdfind -H -e txt')).stdout).toBe('.hid/h.txt\na.txt\n');
    expect((await sh.run('fdfind -t d')).stdout).toBe('src/\n');
  });

  it('shows files plainly when piped, and framed on a terminal', async () => {
    const { sh, put } = await boot('bat', 'eza', 'file');
    await put('s.sh', '#!/bin/bash\necho "hi" # greet\n');
    expect((await sh.run('batcat s.sh | cat')).stdout).toBe('#!/bin/bash\necho "hi" # greet\n');
    const shown = (await sh.run('batcat s.sh', screen([]).io)).stdout;
    expect(shown).toContain('\x1b[33m"hi"\x1b[0m');
    expect(shown.replace(/\x1b\[[0-9;]*m/g, '')).toContain('   2   │ echo "hi" # greet');
    expect((await sh.run('file s.sh Documents')).stdout).toBe('s.sh:      Bourne-Again shell script, ASCII text executable\nDocuments: directory\n');
    expect((await sh.run('mkdir -p t/u; touch t/u/x; eza --tree t')).stdout).toBe('t\n└── u\n    └── x\n');
  });

  it('packs, lists and unpacks a folder, and never writes outside the chosen one', async () => {
    const { sh, put, system } = await boot('zip', 'unzip');
    await sh.run('mkdir -p d/e');
    await put('d/e/x.txt', 'x\n');
    expect((await sh.run('zip -r pack d')).stdout).toContain('adding: d/e/x.txt');
    expect((await sh.run('unzip pack -d out')).code).toBe(0);
    expect((await sh.run('cat out/d/e/x.txt')).stdout).toBe('x\n');
    expect(await sh.run('unzip pack -d out')).toMatchObject({ code: 1, stderr: expect.stringContaining('already exists') });
    await put('bad.zip', 'PK\x03\x04tuxos-practice-zip\n[{"path":"../../evil","content":"x","mode":420,"mtime":0}]');
    await sh.run('unzip bad.zip -d out');
    expect((await system.dispatch('fs.read', { path: '/home/ada/out/evil' })).ok).toBe(true);
    await put('not.zip', 'hello');
    expect((await sh.run('unzip not.zip')).code).toBe(9);
  });

  it('has tldr examples only for commands that exist here', async () => {
    const { sh } = await boot('tldr');
    // tar comes with the Learn Linux module, which isn't loaded here.
    const known = new Set(['tar', ...(await sh.run('help')).stdout.split('\n').map(line => line.split('\t')[0]!)]);
    expect([...pages().keys()].filter(name => !known.has(name) && !PACKAGE_COMMANDS.includes(name))).toEqual([]);
    for (const page of pages().values()) expect(page.examples.length).toBeGreaterThan(0);
  });

  it('reads the common .gitignore forms', () => {
    const test = ignoreRules('# note\n*.log\n!keep.log\nbuild/\n/top\ndocs/*.md\n');
    expect(['a.log', 'x/a.log', 'top', 'docs/a.md'].every(path => test(path, false))).toBe(true);
    expect(['keep.log', 'x/top', 'docs/x/a.md', 'build'].some(path => test(path, false))).toBe(false);
    expect(test('build', true)).toBe(true);
  });
});

describe('full-screen programs', () => {
  const PACKAGE = { nyancat: 'nyancat', 'cbonsai -l': 'cbonsai', hangman: 'bsdgames', worm: 'bsdgames', rain: 'bsdgames', bastet: 'bastet', ninvaders: 'ninvaders', htop: 'htop', btop: 'btop', bashtop: 'bashtop', bpytop: 'bpytop', ncdu: 'ncdu', fzf: 'fzf' };
  it.each(Object.entries(PACKAGE))('%s opens, quits and gives the terminal back', async (command, pkg) => {
    const { sh } = await boot(pkg);
    for (const [columns, rows] of [[100, 30], [40, 12]]) {
      const view = screen(['x', 'left', ' ', 'down', command === 'hangman' || command === 'fzf' ? 'esc' : 'q'], columns, rows);
      const result = await sh.run(command, view.io);
      expect(result.stderr).toBe('');
      expect(view.raw()).toMatch(/^\x1b\[\?1049h/);
      expect(view.raw().endsWith('\x1b[?1049l')).toBe(true);
    }
    // Ctrl+C ends it too, even while it animates.
    const view = screen([]);
    setTimeout(() => view.abort.abort(), 60);
    expect((await sh.run(command, view.io)).code).toBe(130);
    expect(view.raw().endsWith('\x1b[?1049l')).toBe(true);
    if (pkg !== 'cbonsai') expect((await sh.run(command)).stderr).toContain('this needs a terminal window');
  });

  it('picks from a list with fzf and passes the choice on', async () => {
    const { sh, put } = await boot('fzf');
    await put('fruit', 'apple\nbanana\ncherry\n');
    expect((await sh.run('cat fruit | fzf', screen(['n', 'a', 'n', 'enter']).io)).stdout).toBe('banana\n');
    expect((await sh.run('cat fruit | fzf | cat', screen(['up', 'enter']).io)).stdout).toBe('banana\n');
    expect((await sh.run('cat fruit | fzf', screen(['esc']).io)).code).toBe(130);
    expect(fuzzy('src/main.ts', 'smt')).toBeDefined();
    expect(fuzzy('src/main.ts', 'zz')).toBeUndefined();
  });

  it('lists one name per line into fzf', async () => {
    const { sh } = await boot('fzf');
    expect((await sh.run('ls | fzf -f musi', screen([]).io)).stdout).toBe('Music\n');
  });

  it('asks before ncdu deletes anything', async () => {
    const { sh, put, system } = await boot('ncdu');
    await sh.run('mkdir big');
    await put('big/file', 'x'.repeat(5000));
    const there = async () => (await system.dispatch('fs.stat', { path: '/home/ada/big' })).ok;
    await sh.run('ncdu', screen(['d', 'n', 'q']).io);
    expect(await there()).toBe(true);
    const view = screen(['d', 'y', 'q']);
    await sh.run('ncdu', view.io);
    expect(view.text()).toContain('Delete big and the 1 items in it for good?');
    expect(await there()).toBe(false);
  });

  it('bastet picks a piece that fits badly', () => {
    const board = Array.from({ length: 20 }, (_, row) => Array.from({ length: 10 }, (_, column) => (row > 15 && column ? 1 : 0)));
    const scores = PIECES.map((_, piece) => bestPlace(board, piece));
    expect(scores.indexOf(Math.max(...scores))).toBe(0);
    expect(worstPiece(board, 0)).not.toBe(0);
    expect(worstPiece(board, 1)).toBeLessThan(PIECES.length);
  });
});

describe('practice git', () => {
  it('gives the same names to content and commits as real git', async () => {
    expect(blobHash('')).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(blobHash('hello\n')).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
    const { sh, put } = await boot('git');
    expect(await sh.run('git status')).toMatchObject({ code: 128, stderr: 'fatal: not a git repository (or any of the parent directories): .git\n' });
    await sh.run('mkdir p; cd p; git init');
    await put('p/a.txt', 'one\ntwo\nthree\n');
    expect((await sh.run('git status')).stdout).toContain('Untracked files:\n  (use "git add <file>..." to include in what will be committed)\n\ta.txt\n');
    await sh.run('git add .');
    expect((await sh.run('git commit -m first')).stderr).toContain('git config --global user.name "Your Name"');
    await sh.run('git config --global user.name "Ada L"; git config --global user.email ada@example.com');
    expect((await sh.run('git commit -m first')).stdout).toMatch(/^\[main \(root-commit\) [0-9a-f]{7}\] first\n 1 file changed, 3 insertions\(\+\)\n create mode 100644 a\.txt\n$/);
    expect((await sh.run('git status')).stdout).toBe('On branch main\nnothing to commit, working tree clean\n');
    await put('p/a.txt', 'one\n2\nthree\n');
    expect((await sh.run('git diff')).stdout).toBe('diff --git a/a.txt b/a.txt\nindex 4cb29ea..f04eb26 100644\n--- a/a.txt\n+++ b/a.txt\n@@ -1,3 +1,3 @@\n one\n-two\n+2\n three\n');
    await sh.run('git restore a.txt');
    expect((await sh.run('cat a.txt')).stdout).toBe('one\ntwo\nthree\n');
    await put('p/a.txt', 'one\n');
    await sh.run('git commit -am second');
    expect((await sh.run('git log --oneline')).stdout).toMatch(/^[0-9a-f]{7} second\n[0-9a-f]{7} first\n$/);
    expect((await sh.run('git log')).stdout).toMatch(/^commit [0-9a-f]{40}\nAuthor: Ada L <ada@example\.com>\nDate: {3}\w{3} \w{3} \d+ [\d:]{8} \d{4} [-+]\d{4}\n\n {4}second\n/);
  });

  it('matches a commit made by git itself', async () => {
    // printf 'hello\n' > a.txt; GIT_AUTHOR_DATE and GIT_COMMITTER_DATE='1700000000 +0000' git commit -m first
    vi.useFakeTimers({ toFake: ['Date'], now: 1_700_000_000_000 });
    vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(0);
    const { sh, put } = await boot('git');
    await sh.run('git config --global user.name "Ada L"; git config --global user.email ada@example.com; mkdir -p p/d; cd p; git init');
    await put('p/a.txt', 'hello\n');
    await put('p/d/x.txt', 'x\n');
    await sh.run('git add .; git commit -m first');
    expect((await sh.run('git log')).stdout).toContain('commit c7e23a53c6eb42c7b9d9c65be9099e133e620ba8\n');
    vi.restoreAllMocks();
  });

  it('is clear about what it leaves out', async () => {
    const { sh } = await boot('git');
    expect((await sh.run('git push')).stderr).toBe("git: 'push' isn't part of the practice git. Run git help to see what is.\n");
    expect((await sh.run('git branch')).stderr).toContain('Linux Lab');
    expect((await sh.run('git comit')).stderr).toContain('The most similar command is\n\tcommit');
  });
});
