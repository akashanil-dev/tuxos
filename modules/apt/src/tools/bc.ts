// bc: whole and decimal numbers of any length, kept as a big integer and a count of decimal places.
import { readFile, type Tool } from './shared';

interface Num { n: bigint; s: number }
class BcError extends Error {}
const ten = (power: number) => 10n ** BigInt(power);
const num = (value: number | bigint): Num => ({ n: BigInt(value), s: 0 });
const abs = (value: bigint) => (value < 0n ? -value : value);
const rescale = (a: Num, s: number): Num => (s >= a.s ? { n: a.n * ten(s - a.s), s } : { n: a.n / ten(a.s - s), s });
const add = (a: Num, b: Num): Num => { const s = Math.max(a.s, b.s); return { n: rescale(a, s).n + rescale(b, s).n, s }; };
const neg = (a: Num): Num => ({ n: -a.n, s: a.s });
const mul = (a: Num, b: Num, scale: number): Num => rescale({ n: a.n * b.n, s: a.s + b.s }, Math.min(a.s + b.s, Math.max(scale, a.s, b.s)));
const div = (a: Num, b: Num, scale: number): Num => {
  if (!b.n) throw new BcError('Divide by zero');
  const shift = scale + b.s - a.s;
  return { n: shift >= 0 ? a.n * ten(shift) / b.n : a.n / (b.n * ten(-shift)), s: scale };
};
const compare = (a: Num, b: Num) => { const d = add(a, neg(b)).n; return d < 0n ? -1 : d > 0n ? 1 : 0; };
const whole = (a: Num) => Number(rescale(a, 0).n);

function sqrt(a: Num, scale: number): Num {
  if (a.n < 0n) throw new BcError('Square root of a negative number');
  const s = Math.max(scale, a.s), target = rescale(a, s * 2).n;
  if (!target) return { n: 0n, s };
  let guess = 1n << BigInt(target.toString(2).length / 2 + 1 | 0);
  for (;;) { const next = (guess + target / guess) >> 1n; if (next >= guess) return { n: guess, s }; guess = next; }
}

function power(a: Num, b: Num, scale: number): Num {
  const exponent = whole(b);
  if (Math.abs(exponent) * Math.max(1, abs(a.n).toString().length) > 100_000) throw new BcError('That number is too big for this practice bc');
  if (exponent < 0) return div(num(1), { n: a.n ** BigInt(-exponent), s: a.s * -exponent }, scale);
  return rescale({ n: a.n ** BigInt(exponent), s: a.s * exponent }, Math.min(a.s * exponent, Math.max(scale, a.s)));
}

// The -l functions: short series, worked out with spare digits that are cut off at the end.
function series(first: Num, next: (term: Num, step: number) => Num): Num {
  let sum = first, term = first;
  for (let step = 1; step < 5000 && term.n; step++) { term = next(term, step); sum = add(sum, term); }
  return sum;
}
function exp(x: Num, scale: number): Num {
  if (Math.abs(whole(x)) > 5000) throw new BcError('That number is too big for this practice bc');
  if (x.n < 0n) return div(num(1), exp(neg(x), scale + 5), scale);
  const work = scale + 10 + Math.ceil(whole(x) / 2);
  let small = x, halved = 0;
  while (compare(small, num(1)) > 0) { small = div(small, num(2), work); halved++; }
  let value = series(rescale(num(1), work), (term, step) => div(mul(term, small, work), num(step), work));
  while (halved--) value = mul(value, value, work);
  return rescale(value, scale);
}
function log(x: Num, scale: number): Num {
  if (x.n <= 0n) return rescale(neg({ n: ten(scale) - 1n, s: 0 }), scale);
  const work = scale + 12;
  let near = rescale(x, Math.max(work, x.s)), doubled = 1n;
  while (compare(near, num(2)) > 0 || compare(near, { n: 5n, s: 1 }) < 0) { near = sqrt(near, work); doubled *= 2n; }
  const t = div(add(near, num(-1)), add(near, num(1)), work), square = mul(t, t, work);
  let odd = t, sum = t;
  for (let step = 3; odd.n && step < 5000; step += 2) { odd = mul(odd, square, work); sum = add(sum, div(odd, num(step), work)); }
  return rescale({ n: sum.n * 2n * doubled, s: sum.s }, scale);
}
function arctan(x: Num, scale: number): Num {
  const work = scale + 12;
  let small = rescale(x, Math.max(work, x.s)), doubled = 1n;
  while (abs(small.n) > ten(small.s) / 5n) { small = div(small, add(num(1), sqrt(add(num(1), mul(small, small, work)), work)), work); doubled *= 2n; }
  const square = neg(mul(small, small, work));
  let odd = small, sum = small;
  for (let step = 3; odd.n && step < 5000; step += 2) { odd = mul(odd, square, work); sum = add(sum, div(odd, num(step), work)); }
  return rescale({ n: sum.n * doubled, s: sum.s }, scale);
}
function sine(x: Num, scale: number, quarter = false): Num {
  const work = scale + 12 + abs(rescale(x, 0).n).toString().length;
  const pi = mul(arctan(num(1), work), num(4), work);
  let angle = quarter ? add(x, div(pi, num(2), work)) : x;
  const turns = div(angle, mul(pi, num(2), work), 0);
  angle = rescale(add(angle, neg(mul(turns, mul(pi, num(2), work), work))), work);
  const square = neg(mul(angle, angle, work));
  return rescale(series(angle, (term, step) => div(mul(term, square, work), num(2 * step * (2 * step + 1)), work)), scale);
}

export function format(value: Num): string {
  const sign = value.n < 0n ? '-' : '', digits = abs(value.n).toString().padStart(value.s + 1, '0');
  const before = digits.slice(0, digits.length - value.s), after = value.s ? `.${digits.slice(-value.s)}` : '';
  if (!value.n) return '0';
  const text = `${sign}${before === '0' && after ? '' : before}${after}`;
  return text.length <= 69 ? text : text.match(/.{1,68}/g)!.join('\\\n');
}

export class Calculator {
  scale = 0;
  private last = num(0);
  private readonly names = new Map<string, Num>();
  constructor(private readonly library = false) { if (library) this.scale = 20; }

  /** Runs one line and returns what it prints, or null after `quit`. */
  run(line: string): string | null {
    let out = '';
    for (const part of line.replace(/\/\*.*?\*\//g, ' ').replace(/#.*/, '').split(/[;\n]/)) {
      const text = part.trim();
      if (!text) continue;
      if (text === 'quit' || text === 'halt') return null;
      if (/^"[^"]*"$/.test(text)) { out += text.slice(1, -1); continue; }
      const parser = new Parser(text, this.library, this);
      const { value, silent } = parser.statement();
      if (!silent) { this.last = value; out += `${format(value)}\n`; }
    }
    return out;
  }
  get(name: string): Num { return name === 'scale' ? num(this.scale) : name === 'last' || name === '.' ? this.last : this.names.get(name) ?? num(0); }
  set(name: string, value: Num): void {
    if (name === 'scale') this.scale = Math.min(200, Math.max(0, whole(value)));
    else if (['last', 'ibase', 'obase'].includes(name)) throw new BcError(`this practice bc can't change ${name}`);
    else this.names.set(name, value);
  }
}

class Parser {
  private at = 0;
  private readonly tokens: string[];
  constructor(private readonly text: string, private readonly library: boolean, private readonly bc: Calculator) {
    this.tokens = text.match(/\d+(?:\.\d*)?|\.\d+|\.|[a-z][a-z0-9_]*|\+\+|--|[-+*/%^<>=!]=|&&|\|\||[^\s]/g) ?? [];
  }
  private fail(): never { throw new BcError('syntax error'); }
  private take(...options: string[]): string | undefined { return options.includes(this.tokens[this.at] ?? '') ? this.tokens[this.at++] : undefined; }
  private need(token: string): void { if (!this.take(token)) this.fail(); }

  statement(): { value: Num; silent: boolean } {
    const silent = /^[a-z][a-z0-9_]*\s*(?:[-+*/%^]?=)(?!=)/.test(this.text);
    const value = this.expression();
    if (this.at < this.tokens.length) this.fail();
    return { value, silent };
  }
  private expression(): Num {
    const name = this.tokens[this.at] ?? '', operator = this.tokens[this.at + 1] ?? '';
    if (/^[a-z]/.test(name) && /^[-+*/%^]?=$/.test(operator)) {
      this.at += 2;
      const right = this.expression();
      const value = operator === '=' ? right : this.apply(operator[0]!, this.bc.get(name), right);
      this.bc.set(name, value);
      return value;
    }
    let left = this.sum();
    for (let sign = this.take('<', '>', '<=', '>=', '==', '!='); sign; sign = this.take('<', '>', '<=', '>=', '==', '!=')) {
      const order = compare(left, this.sum());
      left = num(({ '<': order < 0, '>': order > 0, '<=': order <= 0, '>=': order >= 0, '==': order === 0, '!=': order !== 0 } as Record<string, boolean>)[sign] ? 1 : 0);
    }
    return left;
  }
  private sum(): Num {
    let left = this.product();
    for (let sign = this.take('+', '-'); sign; sign = this.take('+', '-')) left = this.apply(sign, left, this.product());
    return left;
  }
  private product(): Num {
    let left = this.sign();
    for (let sign = this.take('*', '/', '%'); sign; sign = this.take('*', '/', '%')) left = this.apply(sign, left, this.sign());
    return left;
  }
  // As in bc, -2^2 is 4: the minus belongs to the number.
  private sign(): Num { return this.raise(); }
  private raise(): Num {
    const base = this.take('-') ? neg(this.atom()) : this.atom();
    return this.take('^') ? power(base, this.take('-') ? neg(this.raise()) : this.raise(), this.bc.scale) : base;
  }
  private apply(sign: string, a: Num, b: Num): Num {
    const scale = this.bc.scale;
    if (sign === '+') return add(a, b);
    if (sign === '-') return add(a, neg(b));
    if (sign === '*') return mul(a, b, scale);
    if (sign === '/') return div(a, b, scale);
    if (sign === '^') return power(a, b, scale);
    const wide = Math.max(scale + b.s, a.s);
    return rescale(add(a, neg({ ...((q: Num) => ({ n: q.n * b.n, s: q.s + b.s }))(div(a, b, scale)) })), wide);
  }
  private atom(): Num {
    const token = this.tokens[this.at++];
    if (token === undefined) this.fail();
    if (token === '(') { const value = this.expression(); this.need(')'); return value; }
    if (token === '-') return neg(this.atom());
    if (/^[\d.]*\d[\d.]*$/.test(token)) { const [before = '', after = ''] = token.split('.'); return { n: BigInt(before + after || '0'), s: after.length }; }
    if (token === '.') return this.bc.get('last');
    if (!/^[a-z]/.test(token)) this.fail();
    if (!this.take('(')) return this.bc.get(token);
    const value = this.expression();
    this.need(')');
    const scale = this.bc.scale;
    if (token === 'sqrt') return sqrt(value, scale);
    if (token === 'length') return num(abs(value.n).toString().length);
    if (token === 'scale') return num(value.s);
    const known: Record<string, (x: Num, s: number) => Num> = { s: sine, c: (x, s) => sine(x, s, true), a: arctan, l: log, e: exp };
    if (known[token] && this.library) return known[token]!(value, scale);
    throw new BcError(known[token] ? `Function ${token} not defined. Start bc -l to get it.` : `Function ${token} not defined.`);
  }
}

export const bc: Tool = async ctx => {
  const files = ctx.args.filter(arg => !arg.startsWith('-')), flags = ctx.args.filter(arg => arg.startsWith('-'));
  if (flags.some(flag => !['-l', '-q', '-ql', '-lq', '--mathlib', '--quiet'].includes(flag))) { ctx.stderr('Usage: bc [-l] [-q] [FILE]...\n  -l  adds s, c, a, l and e, and 20 decimal places\n'); return 1; }
  const calculator = new Calculator(flags.some(flag => flag.includes('l') || flag === '--mathlib'));
  const run = (line: string) => {
    try {
      const out = calculator.run(line);
      if (out === null) return false;
      if (out) ctx.stdout(out);
    } catch (error) {
      if (!(error instanceof BcError)) throw error;
      ctx.stderr(error.message === 'syntax error' ? '(standard_in) 1: syntax error\n' : `Runtime error: ${error.message}\n`);
    }
    return true;
  };
  for (const file of files) {
    const text = readFile(ctx, 'bc', file);
    if (text === undefined) return 1;
    for (const line of text.split('\n')) if (!run(line)) return 0;
  }
  if (ctx.stdin || !ctx.readLine) { for (const line of ctx.stdin.split('\n')) if (!run(line)) return 0; return 0; }
  if (!flags.some(flag => flag.includes('q'))) ctx.stdout('bc 1.07.1\nType a sum such as 7*6 and press Enter. For decimals, first type scale=2. Type quit to leave.\n');
  while (!ctx.signal?.aborted) {
    const line = await ctx.readLine('');
    if (line === null) return ctx.signal?.aborted ? 130 : 0;
    if (!run(line)) return 0;
  }
  return 130;
};
