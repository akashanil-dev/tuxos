// Arithmetic for the calculator and the spreadsheet. A small parser rather than eval, so a formula in a
// file can only ever calculate.

export type CellLookup = (column: number, row: number) => string;
const CELL = /^([A-Z])(\d{1,2})/;

/** Evaluate `2 + 3 * (4 - 1)`, `2^8`, `50%`, and with cells also `A1 * 2` and `SUM(A1:A5)`. */
export function evaluate(source: string, cell?: (column: number, row: number) => number): number {
  let rest = source.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').toUpperCase();
  const take = (text: string) => { if (!rest.startsWith(text)) return false; rest = rest.slice(text.length); return true; };
  const match = (pattern: RegExp) => { const found = pattern.exec(rest); if (found) rest = rest.slice(found[0].length); return found; };
  const fail = (): never => { throw new Error('Check this calculation'); };

  function sum(): number {
    let value = product();
    for (;;) {
      if (take('+')) value += product();
      else if (take('-')) value -= product();
      else return value;
    }
  }
  function product(): number {
    let value = signed();
    for (;;) {
      if (take('*')) value *= signed();
      else if (take('/')) { const by = signed(); if (by === 0) throw new Error('Cannot divide by zero'); value /= by; }
      else return value;
    }
  }
  function signed(): number { return take('-') ? -signed() : take('+') ? signed() : power(); }
  function power(): number {
    let value = atom();
    while (take('%')) value /= 100;
    return take('^') ? value ** signed() : value;
  }
  function atom(): number {
    if (take('(')) { const value = sum(); if (!take(')')) fail(); return value; }
    const number = match(/^(\d+\.?\d*|\.\d+)/);
    if (number) return Number(number[0]);
    if (cell) {
      const name = match(/^(SUM|AVERAGE|MIN|MAX)\(/)?.[1];
      if (name) {
        const from = match(CELL) ?? fail(); if (!take(':')) fail();
        const to = match(CELL) ?? fail(); if (!take(')')) fail();
        const values: number[] = [];
        for (let row = Number(from[2]); row <= Number(to[2]); row++)
          for (let column = from[1]!.charCodeAt(0); column <= to[1]!.charCodeAt(0); column++) values.push(cell(column - 65, row - 1));
        const total = values.reduce((a, b) => a + b, 0);
        if (!values.length) return 0;
        return name === 'SUM' ? total : name === 'AVERAGE' ? total / values.length : name === 'MIN' ? Math.min(...values) : Math.max(...values);
      }
      const reference = match(CELL);
      if (reference) return cell(reference[1]!.charCodeAt(0) - 65, Number(reference[2]) - 1);
    }
    return fail();
  }
  const value = sum();
  if (rest || !Number.isFinite(value)) fail();
  return value;
}

export const formatNumber = (value: number) => String(Number(value.toPrecision(12)));

/** What a cell shows: its text, or the result when it starts with "=". */
export function cellText(read: CellLookup, column: number, row: number): string {
  const raw = read(column, row);
  if (!raw.startsWith('=')) return raw;
  try { return formatNumber(cellValue(read, column, row, new Set())); }
  catch (error) { return error instanceof Error && error.message === 'loop' ? '#LOOP' : '#ERROR'; }
}
function cellValue(read: CellLookup, column: number, row: number, visiting: Set<string>): number {
  const raw = read(column, row).trim();
  if (!raw.startsWith('=')) return Number(raw) || 0;
  const key = `${column},${row}`;
  if (visiting.has(key)) throw new Error('loop');
  visiting.add(key);
  const value = evaluate(raw.slice(1), (c, r) => cellValue(read, c, r, visiting));
  visiting.delete(key);
  return value;
}

export function toCsv(rows: string[][]): string {
  return rows.map(row => row.map(cell => /[",\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell).join(',')).join('\n') + '\n';
}
export function fromCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) { if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (char === '"') quoted = false; else cell += char; }
    else if (char === '"') quoted = true;
    else if (char === ',') { rows.at(-1)!.push(cell); cell = ''; }
    else if (char === '\n') { rows.at(-1)!.push(cell); cell = ''; rows.push([]); }
    else if (char !== '\r') cell += char;
  }
  if (cell || rows.at(-1)!.length) rows.at(-1)!.push(cell); else rows.pop();
  return rows;
}
