// Line-by-line differences in git's "unified" form.
export interface Change { kind: ' ' | '-' | '+'; text: string; ended: boolean }

function split(text: string): { text: string; ended: boolean }[] {
  if (!text) return [];
  const lines = text.split('\n');
  const ended = lines.at(-1) === '';
  if (ended) lines.pop();
  return lines.map((line, at) => ({ text: line, ended: ended || at < lines.length - 1 }));
}
const same = (a: { text: string; ended: boolean }, b: { text: string; ended: boolean }) => a.text === b.text && a.ended === b.ended;

export function compare(before: string, after: string): Change[] {
  const a = split(before), b = split(after);
  let head = 0, tail = 0;
  while (head < a.length && head < b.length && same(a[head]!, b[head]!)) head++;
  while (tail < a.length - head && tail < b.length - head && same(a[a.length - 1 - tail]!, b[b.length - 1 - tail]!)) tail++;
  const left = a.slice(head, a.length - tail), right = b.slice(head, b.length - tail);
  const out: Change[] = a.slice(0, head).map(line => ({ kind: ' ', ...line }));
  if (left.length * right.length > 4_000_000) {
    // Too large to compare in detail without making the page wait: show it as replaced.
    out.push(...left.map(line => ({ kind: '-' as const, ...line })), ...right.map(line => ({ kind: '+' as const, ...line })));
  } else {
    const wide = right.length + 1, longest = new Uint32Array((left.length + 1) * wide);
    for (let i = left.length - 1; i >= 0; i--) for (let j = right.length - 1; j >= 0; j--) longest[i * wide + j] = same(left[i]!, right[j]!) ? longest[(i + 1) * wide + j + 1]! + 1 : Math.max(longest[(i + 1) * wide + j]!, longest[i * wide + j + 1]!);
    for (let i = 0, j = 0; i < left.length || j < right.length;) {
      if (i < left.length && j < right.length && same(left[i]!, right[j]!)) { out.push({ kind: ' ', ...left[i]! }); i++; j++; } else if (i < left.length && (j >= right.length || longest[(i + 1) * wide + j]! >= longest[i * wide + j + 1]!)) out.push({ kind: '-', ...left[i++]! });
      else out.push({ kind: '+', ...right[j++]! });
    }
  }
  out.push(...a.slice(a.length - tail).map(line => ({ kind: ' ' as const, ...line })));
  // Like git, slide a block of only added or only removed lines down as far as it goes, so it ends where people expect.
  for (let at = 0; at < out.length;) {
    if (out[at]!.kind === ' ') { at++; continue; }
    let end = at;
    while (end < out.length && out[end]!.kind !== ' ') end++;
    const kind = out[at]!.kind;
    if (out.slice(at, end).every(change => change.kind === kind)) while (end < out.length && out[end]!.kind === ' ' && same(out[at]!, out[end]!)) { out[at]!.kind = ' '; out[end]!.kind = kind; at++; end++; }
    at = end;
  }
  return out;
}

export const count = (changes: Change[]) => ({ added: changes.filter(change => change.kind === '+').length, removed: changes.filter(change => change.kind === '-').length });

export function hunks(changes: Change[], paint: (code: string | number, text: string) => string): string {
  let out = '';
  const old = [0], now = [0];
  for (const change of changes) { old.push(old.at(-1)! + (change.kind === '+' ? 0 : 1)); now.push(now.at(-1)! + (change.kind === '-' ? 0 : 1)); }
  for (let at = 0; at < changes.length;) {
    if (changes[at]!.kind === ' ') { at++; continue; }
    const start = Math.max(0, at - 3);
    let end = at, quiet = 0;
    for (; end < changes.length && quiet <= 6; end++) quiet = changes[end]!.kind === ' ' ? quiet + 1 : 0;
    end = Math.min(changes.length, end - Math.max(0, quiet - 3));
    const range = (from: number, size: number) => `${size ? from + 1 : from}${size === 1 ? '' : `,${size}`}`;
    let heading = '';
    for (let back = start - 1; back >= 0; back--) if (changes[back]!.kind !== '+' && /^[A-Za-z_$]/.test(changes[back]!.text)) { heading = ` ${changes[back]!.text.slice(0, 80).trimEnd()}`; break; }
    out += `${paint(36, `@@ -${range(old[start]!, old[end]! - old[start]!)} +${range(now[start]!, now[end]! - now[start]!)} @@`)}${heading}\n`;
    for (const change of changes.slice(start, end)) out += `${paint(change.kind === '+' ? 32 : change.kind === '-' ? 31 : '', change.kind + change.text)}\n${change.ended ? '' : '\\ No newline at end of file\n'}`;
    at = end;
  }
  return out;
}
