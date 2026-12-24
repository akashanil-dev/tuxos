// Finds the topic a question is about. Each topic lists a few ways people ask for it; a question is compared with
// every one of them, with rare words counting more than common ones. Only phrases sharing a word are looked at, so
// the cost grows with the matches rather than with the size of the guide.

const STOP = new Set(('a all an and are as at be been but by can could did do does doing for from get give go got had has have how i '
  + 'if in into is it its just let like may me my of on or our out please show should so some tell than that the their them then there '
  + 'these they thing this to us use using want was way we were what when where which who whose will with would you your am im '
  + 'dont cant doesnt isnt wont ive id ill whats hows wheres theres thats explain about here everything nothing something each other next now exactly really please while after before because').split(' '));

/** Words that mean the same here. The first of each group stands for all of them. */
const SAME = [
  'computer pc laptop machine device', 'delete erase trash wipe', 'uninstall remove purge', 'picture photo image pic photos images pictures',
  'wallpaper background', 'app application program software tool', 'folder directory', 'website site webpage', 'internet online network wifi',
  'save keep store', 'lose lost gone disappeared vanished missing disappear', 'shortcut hotkey keybinding', 'penguin vasu', 'slow sluggish laggy lag stutter forever ages long', 'exit quit leave close stop', 'lab linuxlab',
  'distro distribution', 'backup back-up', 'beginner newbie noob', 'phone mobile iphone android ipad tablet', 'error problem issue message',
  'safe secure', 'private privacy track spy', 'reset restart', 'big large size huge space max maximum limit', 'copy clipboard', 'password passwd passcode', 'forgot forget remember forgotten',
  'account signup register', 'signin login logon signout logout', 'pick choose select best', 'youtube google facebook netflix instagram reddit', 'game gaming play valorant fortnite minecraft', 'move transfer migrate', 'break harm damage destroy hurt ruin', 'executable runnable',
  'sound audio hear speaker', 'virtual vm virtualbox', 'spreadsheet excel', 'document word essay letter homework', 'write type', 'full whole entire',
  'resize bigger smaller', 'ai openai chatgpt gemini', 'connection offline', 'switch change', 'open launch', 'windows microsoft', 'multiple several two both',
];
const CANON = new Map(SAME.flatMap((group) => { const [first, ...rest] = group.split(' '); return rest.map((word) => [stem(word), stem(first!)] as const); }));

function stem(word: string): string {
  if (word.length < 4 || /^\d/.test(word)) return word;
  let out = word.replace(/'s$/, '');
  if (/(ss|us|is|os)$/.test(out)) return out;
  out = out.replace(/ies$/, 'y').replace(/s$/, '');
  if (out.length > 5) out = out.replace(/(.)\1ing$/, '$1').replace(/(ing|ed)$/, '');
  return out.length > 3 ? out.replace(/e$/, '') : out;
}
export function tokens(text: string): string[] {
  const words = text.toLowerCase().replace(/[’‘]/g, "'").replace(/back up/g, 'backup').replace(/>>?/g, ' redirect ').replace(/\|/g, ' pipe ').replace(/(sign|log) (up|in|out)\b/g, '$1$2').replace(/dual boot/g, 'dualboot').replace(/linux lab/g, 'linux linuxlab')
    .replace(/n't\b/g, 'nt').match(/[a-z0-9][a-z0-9+#.-]*[a-z0-9+#]|[a-z0-9]/g) ?? [];
  const telling = words.filter((word) => !STOP.has(word));
  // “Who are you?” has only common words, so it counts as one expression.
  if (!telling.length) return words.length ? [words.join(' ')] : [];
  return [...new Set(telling.map(stem).map((word) => CANON.get(word) ?? word))];
}

/** Whether two words differ by one or two slips, including swapped neighbours. */
function near(a: string, b: string): boolean {
  const limit = a.length >= 8 ? 2 : 1;
  if (Math.abs(a.length - b.length) > limit) return false;
  let before: number[] = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j]!, before[j - 2]! + 1);
    }
    before = row; row = next;
  }
  return row[b.length]! <= limit;
}

export interface Hit { id: string; /** From 0 to 1: how much of the question and the phrase agree. */ score: number }

export class SearchIndex {
  private readonly phrases: { id: string; length: number }[] = [];
  private readonly postings = new Map<string, number[]>();
  private readonly weights = new Map<string, number>();

  constructor(topics: Iterable<{ id: string; phrases: string[] }>) {
    const words: string[][] = [];
    const topicsWith = new Map<string, Set<string>>();
    let count = 0;
    for (const { id, phrases } of topics) {
      count++;
      for (const phrase of phrases) {
        const list = tokens(phrase);
        if (!list.length) continue;
        const at = this.phrases.push({ id, length: 0 }) - 1;
        words.push(list);
        for (const word of list) {
          const at_ = this.postings.get(word); if (at_) at_.push(at); else this.postings.set(word, [at]);
          const having = topicsWith.get(word); if (having) having.add(id); else topicsWith.set(word, new Set([id]));
        }
      }
    }
    for (const [word, having] of topicsWith) this.weights.set(word, Math.log(1 + count / having.size));
    words.forEach((list, at) => { this.phrases[at]!.length = Math.hypot(...list.map((word) => this.weights.get(word)!)); });
  }

  search(question: string, limit = 4): Hit[] {
    const unknown = Math.log(1 + this.phrases.length / 2);
    let norm = 0;
    const scores = new Map<number, number>();
    for (const asked of tokens(question)) {
      let word: string | undefined = asked, trust = 1;
      if (!this.postings.has(asked)) {
        word = asked.length >= 5 ? [...this.postings.keys()].find((known) => known.length >= 5 && near(asked, known)) : undefined;
        trust = 0.8;
      }
      // A word the guide has never seen makes every match less certain, though less than a missing known one.
      const weight = word ? this.weights.get(word)! * trust : unknown * 0.6;
      norm += weight * weight;
      if (word) for (const at of this.postings.get(word)!) scores.set(at, (scores.get(at) ?? 0) + weight * this.weights.get(word)!);
    }
    const best = new Map<string, number>();
    for (const [at, score] of scores) {
      const phrase = this.phrases[at]!, value = score / (Math.sqrt(norm) * phrase.length);
      if (value > (best.get(phrase.id) ?? 0)) best.set(phrase.id, value);
    }
    return [...best].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score).slice(0, limit);
  }
}
