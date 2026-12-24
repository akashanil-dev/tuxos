import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findProblem, guideAnswer, topicAnswer, TOPICS } from '.';
import { PROBLEMS } from './problems';
import questions from './questions.json';

const root = join(import.meta.dirname, '../../../../..');
const read = (path: string): string => statSync(path).isDirectory()
  ? readdirSync(path).filter((name) => !/node_modules|\.test\.|^guide$|^dist$/.test(name)).map((name) => read(join(path, name))).join('\n')
  : /\.(tsx?|json)$/.test(path) ? readFileSync(path, 'utf8') : '';
const plain = (text: string) => text.replace(/&apos;|[’‘]/g, "'").replace(/&amp;/g, '&').replace(/\\'/g, "'");
const app = plain(['apps/web/src', 'modules', 'packages/shell/src'].map((path) => read(join(root, path))).join('\n'));

const ls = [{ name: 'ls', summary: 'List directory contents' }, { name: 'git', summary: 'Track changes' }, { name: 'sudo', summary: 'Run as root' }];
const topicOf = (question: string) => TOPICS.find((topic) => guideAnswer(question, ls, []).text.endsWith(topic.text))?.id;
const run = (line: string, code: number, stderr = '') => ({ seq: 1, at: 0, ok: true, actor: { kind: 'user', id: 'ada' }, action: { type: 'shell.ran', payload: { line, code, stderr } } }) as never;

describe('what Vasu knows', () => {
  // Add real questions to questions.json as they turn up. If one misses, give its topic another `ask` phrase.
  it('understands questions he was not given', () => {
    const all = Object.entries(questions).flatMap(([id, asked]) => asked.map((question) => ({ id, question })));
    const misses = all.filter(({ id, question }) => topicOf(question) !== id);
    const shown = misses.map(({ id, question }) => `${question} → ${topicOf(question) ?? 'no sure answer'}, not ${id}`);
    expect(misses.length / all.length, shown.join('\n')).toBeLessThanOrEqual(0.1);
  });

  it('has a test question for every topic, and unique IDs', () => {
    expect(Object.keys(questions).sort()).toEqual(TOPICS.map((topic) => topic.id).sort());
    expect(new Set(PROBLEMS.map((problem) => problem.id)).size).toBe(PROBLEMS.length);
  });

  it('names only things that exist in TuxOS', () => {
    const ids = new Set(TOPICS.map((topic) => topic.id));
    const missing: string[] = [];
    for (const item of [...TOPICS, ...PROBLEMS]) {
      for (const id of item.related ?? []) if (!ids.has(id)) missing.push(`${item.id}: topic ${id}`);
      if (item.app && !app.includes(`id: '${item.app}'`)) missing.push(`${item.id}: app ${item.app}`);
      for (const [, name] of item.text.matchAll(/\*\*([^*]+)\*\*/g)) if (!app.includes(plain(name!))) missing.push(`${item.id}: “${name}”`);
    }
    expect(missing).toEqual([]);
  });

  it('knows errors by the words TuxOS really uses', () => {
    const wrong: string[] = [];
    for (const problem of PROBLEMS) {
      if (findProblem(problem.example) !== problem) wrong.push(`${problem.id}: its example is taken for ${findProblem(problem.example)?.id}`);
      if (problem.source && !plain(read(join(root, problem.source))).includes(plain(problem.example))) wrong.push(`${problem.id}: ${problem.source} no longer says “${problem.example}”`);
    }
    expect(wrong).toEqual([]);
  });
});

describe('errors', () => {
  it('explains a pasted message', () => {
    expect(guideAnswer('i get E: Unable to locate package gcc', ls, []).text).toContain('apt search');
    expect(guideAnswer('Your Linux machine has grown too big to keep. Remove programs', ls, []).text).toContain('autoremove');
  });

  it('prefers the window in use, then the last command, then other windows', () => {
    const screen = { focused: 'tux@lab:~$ sudo apt install x\nDaily package download limit reached. Try again tomorrow.', others: 'Linux Lab isn’t available on this server right now.' };
    const failed = [run('cd nope', 1, 'cd: nope: No such file or directory')];
    expect(guideAnswer('why did it fail?', ls, failed, { screen }).text).toMatch(/Daily package[^]*opens again tomorrow/);
    expect(guideAnswer('why did it fail?', ls, failed, { screen: { ...screen, focused: '' } }).text).toContain('cd nope');
    expect(guideAnswer('why did it fail?', ls, [run('ls', 0)], { screen: { ...screen, focused: '' } }).text).toContain('nothing for you to fix');
    expect(guideAnswer('why did it fail?', ls, []).text).toContain('no recent error');
  });

  it('answers the question instead of the last failure when it is about something else', () => {
    expect(guideAnswer('why is linux lab slow', ls, [run('cd nope', 1, 'No such file or directory')]).text).toBe(topicAnswer('lab-slow')!.text);
  });
});

it('finds any installed app by its name', () => {
  const apps = [{ id: 'calculator', title: 'Calculator', description: 'Do sums.' }, { id: 'my-plugin-app', title: 'Moon Phase' }];
  expect(guideAnswer('where can i find the calculator?', ls, [], { apps })).toMatchObject({ app: 'calculator' });
  expect(guideAnswer('open moon phase', ls, [], { apps })).toMatchObject({ app: 'my-plugin-app' });
});

it('forgives typos, and admits what he does not know', () => {
  expect(topicOf('how do i change the walpaper')).toBe('wallpaper');
  for (const question of ['tell me a joke', 'what is the capital of france', 'who won the world cup']) expect(topicOf(question), question).toBeUndefined();
});

it('stays fast as the guide grows', () => {
  guideAnswer('warm up', ls, []);
  const start = performance.now();
  for (let i = 0; i < 500; i++) guideAnswer('how do i move my linux lab to another laptop', ls, []);
  expect((performance.now() - start) / 500).toBeLessThan(5);
});
