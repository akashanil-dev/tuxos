// Vasu without AI. He answers from three sources, all in the browser: the topics in topics/, the error messages in
// problems.ts, and the shell's own help for each installed command. The panel loads this file when it is first needed.

import type { KernelEvent } from '@tuxos/sdk';
import { explainFailure, lastFailure, type GuideCommand } from './failure';
import { PROBLEMS } from './problems';
import { SearchIndex, tokens } from './search';
import { DESKTOP } from './topics/desktop';
import { LAB } from './topics/lab';
import { LEARNING } from './topics/learning';
import { SAVING } from './topics/saving';
import { SWITCHING } from './topics/switching';
import type { GuideAnswer, Problem, Topic } from './types';

export type { GuideCommand } from './failure';
export type { GuideAnswer } from './types';

export interface GuideContext {
  adventure?: { title: string; task: string; hints: string[] };
  adventureComplete?: boolean;
  /** Installed apps, plugins included, so he can find each one without being taught. */
  apps?: { id: string; title: string; description?: string }[];
  /** Error text in the window the learner is using, and in the others. */
  screen?: { focused: string; others: string };
}

export const TOPICS: Topic[] = [...LAB, ...DESKTOP, ...SAVING, ...LEARNING, ...SWITCHING];
const byId = new Map(TOPICS.map((topic) => [topic.id, topic]));

/** From these scores a topic is the answer, is a guess said to be one, or is only offered. Set with questions.json. */
const SURE = 0.5, LIKELY = 0.4, MAYBE = 0.28;

/** Everyday words that are also command names: only treated as commands when quoted or alone. */
const AMBIGUOUS = new Set(['help', 'true', 'false', 'sort', 'head', 'tail', 'touch', 'export', 'env', 'timer', 'next', 'task', 'hint', 'answer', 'clear', 'hello', 'tree', 'echo', 'cat', 'plugin', 'fortune', 'file', 'find', 'make', 'which', 'history', 'boxes', 'less', 'more', 'install', 'test', 'time', 'date', 'kill', 'man', 'cut', 'open', 'save']);
/** What is left of "why did my last command fail?" once these are gone: nothing, so it is about the last error. */
const FAILURE = /\b(fail(s|ed|ure|ing)?|wrong|errors?|(did|do|does)(n'?t| not) work|not work(ing)?|broken|stuck|problem)\b/i;
const FAILURE_WORDS = new Set(tokens('fail failed failure failing wrong error errors work working broken stuck problem last command commands try happened mean means fix went happen why terminal just message says said did not no again still'));

const APP_WORDS = new Set(tokens('open find launch start use app application called located'));

let index: SearchIndex | undefined;
const search = (question: string) => (index ??= new SearchIndex(TOPICS.map(({ id, title, ask }) => ({ id, phrases: [title, ...ask] })))).search(question);

export function findProblem(text: string, only: (problem: Problem) => boolean = () => true): Problem | undefined {
  return text ? PROBLEMS.find((problem) => only(problem) && problem.match.test(text)) : undefined;
}

const offer = (ids: string[] = []) => ids.map((id) => byId.get(id)!).map(({ id, title }) => ({ id, title }));
const fromTopic = ({ text, app, related }: Topic): GuideAnswer => ({ text, app, related: offer(related) });
const fromProblem = ({ text, app, related }: Problem, said?: string): GuideAnswer =>
  ({ text: said ? `I see this on your screen: “${said}”\n\n${text}` : text, app, related: offer(related) });

/** The line of a screen that a problem is about, so the learner sees which message is meant. */
const lineOf = (screen: string, problem: Problem) =>
  (screen.split('\n').reverse().find((line) => problem.match.test(line)) ?? problem.example).trim().slice(0, 160);

/** The full text of one topic, for the buttons under an answer. */
export function topicAnswer(id: string): GuideAnswer | undefined {
  const topic = byId.get(id);
  return topic && fromTopic(topic);
}

export function guideAnswer(question: string, commands: GuideCommand[], recent: KernelEvent[], context: GuideContext = {}): GuideAnswer {
  const asked = question.trim();
  const byName = new Map(commands.map((command) => [command.name, command]));

  const pasted = findProblem(asked);
  if (pasted) return fromProblem(pasted);

  if (FAILURE.test(asked) && tokens(asked).every((word) => FAILURE_WORDS.has(word))) return aboutLastError(byName, recent, context);

  if (/\b(quest|adventure) hint\b|\b(hint|what next|next step|stuck)\b.*\b(quest|adventure)\b|^\W*(give me )?(a |my )?(hint|what next|next step)\W*$/i.test(asked)) return adventureHint(context);

  // "what does chmod do?" is about the command; "how do I make a file executable?" is about the topic.
  const words = asked.toLowerCase().match(/[a-z][\w.-]*/g)?.map((word) => word.replace(/\.$/, '')) ?? [];
  const quoted = [...asked.matchAll(/[`'"“‘]([a-z][\w.-]*)[`'"”’]/gi)].map((match) => match[1]!.toLowerCase());
  const named = asked.match(/^(?:what(?:'s| is| does| do)|explain|define|man|how (?:do i|to|can i) use)\s+(?:the )?([\w.-]+?)(?: command)?(?: do| mean| for)?\s*\??$/i)?.[1]?.toLowerCase();
  const exact = [...quoted, ...(words.length === 1 ? words : []), ...(named && !AMBIGUOUS.has(named) ? [named] : [])];
  const hits = search(asked), best = hits[0];
  const describe = (names: string[]) => [...new Set(names)].map((name) => byName.get(name)).filter((command) => !!command).slice(0, 3)
    .map(({ name, summary, usage }) => `\`${name}\`: ${summary}.${usage ? ` Usage: \`${usage}\`` : ''}`).join('\n\n');
  const suggestions = offer(hits.filter((hit) => hit.score >= MAYBE).slice(0, 3).map((hit) => hit.id));

  const command = describe(exact);
  // A question with more to it than the command’s name, such as “what does chmod 644 mean”, may have a fuller answer.
  if (command && !(best && best.score >= 0.9 && !named && words.length > 1)) return { text: command, related: suggestions };
  if (/\b((which|what|list|show)( are)?( all)?( the| my)? commands|commands (are|do|can))\b/i.test(asked)) {
    return { text: `These commands are installed: ${commands.map(({ name }) => `\`${name}\``).join(', ')}. Ask me about any of them, or type \`help\` in the Terminal.` };
  }
  const installed = appAnswer(asked, context.apps ?? []);
  if (installed && !(best && best.score >= 0.9)) return { ...installed, related: suggestions };
  if (best && best.score >= SURE) {
    // The next best topics come along, so a wrong guess is one click from the right one.
    const topic = byId.get(best.id)!, close = suggestions.map(({ id }) => id).filter((id) => id !== topic.id);
    return { ...fromTopic(topic), related: offer([...new Set([...close, ...(topic.related ?? [])])].slice(0, 4)) };
  }
  const mentioned = describe(words.filter((word) => !AMBIGUOUS.has(word)));
  if (mentioned) return { text: mentioned, related: suggestions };

  if (best && best.score >= LIKELY) {
    const { title, text, app } = byId.get(best.id)!;
    return { text: `I think you mean “${title}”.\n\n${text}`, app, related: suggestions.slice(1) };
  }
  if (suggestions.length) return { text: 'I’m not sure I understood. Is it one of these? You can also ask in other words, or paste an error message.', related: suggestions };
  return {
    text: 'I don’t know that one. I’m working offline, so I answer from my guide: what a command does ("what does `ls` do?"), how TuxOS and Linux Lab work, moving from Windows, and errors. '
      + 'You can paste an error message here.',
    related: offer(['vasu', 'learn-linux', 'linux-lab']),
  };
}

/** “Where is the calculator?”: the question names an app and little else. */
function appAnswer(asked: string, apps: NonNullable<GuideContext['apps']>): GuideAnswer | undefined {
  const words = tokens(asked).filter((word) => !APP_WORDS.has(word));
  const app = apps.find(({ title }) => { const name = tokens(title); return name.length && name.length === words.length && name.every((word) => words.includes(word)); });
  return app && { app: app.id, text: `**${app.title}**${app.description ? `: ${app.description}` : ' is one of the installed apps.'}\n\nOpen it below, or type its name in the launcher.` };
}

function aboutLastError(byName: Map<string, GuideCommand>, recent: KernelEvent[], { screen }: GuideContext): GuideAnswer {
  const here = findProblem(screen?.focused ?? '');
  if (here) return fromProblem(here, lineOf(screen!.focused, here));
  const failure = lastFailure(recent);
  if (failure) {
    // Messages TuxOS words itself have a precise answer; ordinary shell errors are explained with their command.
    const known = findProblem(failure.stderr ?? '', (problem) => !['not-found', 'denied', 'no-file'].includes(problem.id));
    if (!known) return { text: explainFailure(failure, byName) };
    const answer = fromProblem(known);
    return { ...answer, text: `\`${failure.line.slice(0, 160)}\` failed.\n\n${answer.text}` };
  }
  const elsewhere = findProblem(screen?.others ?? '');
  if (elsewhere) return fromProblem(elsewhere, lineOf(screen!.others, elsewhere));
  return {
    text: 'I see no recent error here. Paste the message here, or tell me which app it is about. I cannot see errors in other browser tabs.',
    related: offer(['progress-missing', 'lab-slow', 'fullscreen-programs']),
  };
}

function adventureHint({ adventure, adventureComplete }: GuideContext): GuideAnswer {
  if (adventure) {
    return { app: 'learn-adventure', text: `**${adventure.title}**\n\n${adventure.task}\n\n${adventure.hints[0] ?? 'Open the adventure journal to review the checklist.'}\n\nType \`hint\` in a desktop Terminal, or open Tux’s Adventure for the full checklist.` };
  }
  return adventureComplete
    ? { app: 'try-linux', text: 'You have finished all ten adventure quests. Open **Try Linux** for your next step, or **Play** for more puzzles and courses.' }
    : { app: 'learn-adventure', text: 'Open **Tux’s Adventure** and prepare its files. In a course terminal, `/hint` refers to that course; in an ordinary **Terminal**, `hint` refers to the adventure.' };
}
