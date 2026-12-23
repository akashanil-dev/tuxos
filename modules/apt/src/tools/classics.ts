// The bsdgames collection: hangman, worm, rain, morse, pig and rot13.
import { centre, fullScreen, input, paint, random, type Tool } from './shared';

const WORDS = ('penguin kernel terminal keyboard desktop package library network browser command program computer directory password process '
  + 'variable software hardware internet document calendar download firewall graphics language memory monitor operator pipeline printer '
  + 'repository screen script server session shell storage system window archive backup button container database editor function gateway '
  + 'history journal launcher manager notebook partition question recovery security template upgrade version wallpaper adventure '
  + 'bicycle blanket captain diamond elephant festival garden harbour island jungle kitchen lantern mountain octopus painting rainbow '
  + 'sandwich telescope umbrella village whisper yesterday zebra').split(' ');
const GALLOWS = (misses: number) => [
  '  +---+', '  |   |', `  ${misses > 0 ? 'O' : ' '}   |`, ` ${misses > 2 ? '/' : ' '}${misses > 1 ? '|' : ' '}${misses > 3 ? '\\' : ' '}  |`, ` ${misses > 4 ? '/' : ' '} ${misses > 5 ? '\\' : ' '}  |`, '      |', '=========',
];

export const hangman: Tool = async ctx => {
  if (ctx.tty && ctx.stdoutIsTerminal) {
    return fullScreen(ctx, 'hangman', async (tty, draw) => {
      for (let won = 0, played = 0; !ctx.signal?.aborted;) {
        const word = WORDS[random(WORDS.length)]!, guessed = new Set<string>();
        let message = 'Type a letter to guess. Press Esc to stop.';
        for (;;) {
          const misses = [...guessed].filter(letter => !word.includes(letter)).length;
          const solved = [...word].every(letter => guessed.has(letter)), lost = misses >= 6;
          if (solved || lost) { played += 1; if (solved) won += 1; message = `${solved ? paint('1;32', 'You got it!') : paint('1;31', 'Out of guesses.')} The word was ${paint(1, word)}. Enter: another word · Esc: stop`; }
          draw(centre([
            paint('1;36', 'HANGMAN'), '', ...GALLOWS(misses), '',
            `Word:    ${[...word].map(letter => (guessed.has(letter) ? paint('1;33', letter) : lost ? paint(31, letter) : '_')).join(' ')}`, '',
            `Guessed: ${[...guessed].sort().map(letter => paint(word.includes(letter) ? 32 : 31, letter)).join(' ')}`,
            `Score:   ${won} of ${played}`, '', message,
          ], tty.columns, tty.rows, 50));
          const key = await tty.readKey();
          if (key === null || key === 'esc') return;
          if (solved || lost) { if (key === 'enter' || key === ' ') break; continue; }
          const letter = key.toLowerCase();
          if (!/^[a-z]$/.test(letter)) continue;
          message = guessed.has(letter) ? `You already tried ${letter}.` : word.includes(letter) ? 'Yes!' : `There is no ${letter}.`;
          guessed.add(letter);
        }
      }
    });
  }
  ctx.stderr('hangman: this needs a terminal window\n');
  return 1;
};

export const worm: Tool = ctx => fullScreen(ctx, 'worm', async (tty, draw) => {
  const columns = Math.min(tty.columns - 2, 60), rows = Math.min(tty.rows - 4, 22);
  let body = Array.from({ length: 6 }, (_, at) => ({ x: Math.floor(columns / 2) - at, y: Math.floor(rows / 2) }));
  let going = { x: 1, y: 0 }, growing = 0, score = 0, over = false;
  const taken = (x: number, y: number) => body.some(part => part.x === x && part.y === y);
  const place = () => { for (;;) { const spot = { x: random(columns), y: random(rows), value: 1 + random(9) }; if (!taken(spot.x, spot.y)) return spot; } };
  let food = place();
  const turns: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0] };
  while (!ctx.signal?.aborted) {
    const at = new Map(body.map((part, index) => [`${part.x},${part.y}`, index ? paint(32, 'o') : paint('1;32', '@')]));
    at.set(`${food.x},${food.y}`, paint('1;33', String(food.value)));
    draw([`${paint('1;36', ' Worm')}   Score: ${score}   ${over ? paint('1;31', 'The worm crashed! Enter: again · q: quit') : 'Arrow keys to steer · q to quit'}`,
      `+${'-'.repeat(columns)}+`, ...Array.from({ length: rows }, (_, y) => `|${Array.from({ length: columns }, (_, x) => at.get(`${x},${y}`) ?? ' ').join('')}|`), `+${'-'.repeat(columns)}+`]);
    const began = Date.now(), wait = over ? undefined : Math.max(60, 150 - score);
    // Keep the pace steady however many keys are pressed.
    for (let left = wait; left === undefined || left > 0; left = wait! - (Date.now() - began)) {
      const key = await tty.readKey(left);
      if (key === 'q' || key === 'esc' || (key === null && ctx.signal?.aborted)) return;
      if (over) {
        if (key !== 'enter') continue;
        body = Array.from({ length: 6 }, (_, index) => ({ x: Math.floor(columns / 2) - index, y: Math.floor(rows / 2) }));
        going = { x: 1, y: 0 }; growing = 0; score = 0; over = false; food = place(); break;
      }
      const turn = key ? turns[key] : undefined;
      if (turn && !(body[0]!.x + turn[0] === body[1]!.x && body[0]!.y + turn[1] === body[1]!.y)) going = { x: turn[0], y: turn[1] };
      if (key === null) break;
    }
    if (over) continue;
    const head = { x: body[0]!.x + going.x, y: body[0]!.y + going.y };
    if (head.x < 0 || head.y < 0 || head.x >= columns || head.y >= rows || taken(head.x, head.y)) { over = true; continue; }
    body.unshift(head);
    if (head.x === food.x && head.y === food.y) { score += food.value; growing += food.value; food = place(); }
    if (growing) growing -= 1; else body.pop();
  }
});

export const rain: Tool = ctx => fullScreen(ctx, 'rain', async (tty, draw) => {
  const drops: { x: number; y: number; age: number }[] = [];
  const shapes = [['.'], ['o'], ['O'], [' - ', '|.|', ' - '], ['  -  ', ' / \\ ', '| O |', ' \\ / ', '  -  ']];
  while (!ctx.signal?.aborted) {
    const grid = Array.from({ length: tty.rows - 1 }, () => Array<string>(tty.columns).fill(' '));
    for (const drop of drops) shapes[drop.age]!.forEach((line, row) => [...line].forEach((char, column) => {
      const y = drop.y + row - (shapes[drop.age]!.length >> 1), x = drop.x + column - (line.length >> 1);
      if (char !== ' ' && grid[y]?.[x] !== undefined) grid[y]![x] = paint(drop.age < 2 ? '1;36' : '34', char);
    }));
    draw([...grid.map(row => row.join('')), paint(90, 'Press q to stop')]);
    for (const drop of drops) drop.age += 1;
    while (drops[0] && drops[0].age >= shapes.length) drops.shift();
    drops.push({ x: random(tty.columns), y: random(tty.rows - 1), age: 0 });
    if (['q', 'esc'].includes(await tty.readKey(110) ?? '')) return;
  }
});

const MORSE: Record<string, string> = Object.fromEntries(('a.- b-... c-.-. d-.. e. f..-. g--. h.... i.. j.--- k-.- l.-.. m-- n-. o--- p.--. q--.- r.-. s... t- u..- v...- w.-- x-..- y-.-- z--.. '
  + '0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----.').split(' ').map(code => [code[0]!, code.slice(1)]));
const words = (ctx: Parameters<Tool>[0]) => (ctx.args.length ? `${ctx.args.join(' ')}\n` : ctx.stdin);

export const morse: Tool = ctx => {
  const text = words(ctx).toLowerCase();
  if (!text) { ctx.stderr('Usage: morse TEXT, or echo TEXT | morse\n'); return 1; }
  ctx.stdout(`${text.replace(/\n$/, '').split('\n').map(line => line.split(/\s+/).map(word => [...word].map(char => MORSE[char]).filter(Boolean).join(' ')).join('   ')).join('\n')}\n`);
  return 0;
};

export const pig: Tool = ctx => {
  const text = words(ctx);
  if (!text) { ctx.stderr('Usage: echo TEXT | pig\n'); return 1; }
  ctx.stdout(text.replace(/[A-Za-z]+/g, word => {
    const start = /^(?:[^aeiou]*qu|[^aeiou][^aeiouy]*|)/i.exec(word)![0];
    const rest = word.slice(start.length);
    if (!rest) return `${word}ay`;
    const turned = start ? `${rest}${start.toLowerCase()}ay` : `${word}way`;
    return /^[A-Z]/.test(word) ? turned[0]!.toUpperCase() + turned.slice(1) : turned;
  }));
  return 0;
};

export const rot13: Tool = ctx => {
  const text = input(ctx, 'rot13', ctx.args);
  if (text === undefined) return 1;
  if (!text) { ctx.stderr('Usage: echo TEXT | rot13\n'); return 1; }
  ctx.stdout(text.replace(/[a-z]/gi, char => String.fromCharCode((char <= 'Z' ? 90 : 122) >= char.charCodeAt(0) + 13 ? char.charCodeAt(0) + 13 : char.charCodeAt(0) - 13)));
  return 0;
};
