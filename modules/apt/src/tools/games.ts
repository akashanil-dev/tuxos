// bastet and ninvaders.
import { centre, fullScreen, paint, random, type Tool } from './shared';

type Cells = [number, number][];
/** The seven pieces, as cells in a box of the given size; turning is worked out from that. */
export const PIECES: { size: number; colour: number; cells: Cells }[] = [
  { size: 4, colour: 46, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] }, { size: 2, colour: 43, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { size: 3, colour: 45, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] }, { size: 3, colour: 42, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { size: 3, colour: 41, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] }, { size: 3, colour: 44, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { size: 3, colour: 47, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
];
const WIDE = 10, HIGH = 20;
type Board = number[][];
const turned = (piece: number, turns: number): Cells => {
  const { size, cells } = PIECES[piece]!;
  let out = cells;
  for (let turn = 0; turn < turns % 4; turn++) out = out.map(([x, y]) => [size - 1 - y, x]);
  return out;
};
const fits = (board: Board, cells: Cells, x: number, y: number) => cells.every(([cx, cy]) => x + cx >= 0 && x + cx < WIDE && y + cy < HIGH && (y + cy < 0 || !board[y + cy]![x + cx]));
export function land(board: Board, cells: Cells, x: number, y: number, colour: number): { board: Board; lines: number } {
  const next = board.map(row => [...row]);
  for (const [cx, cy] of cells) if (y + cy >= 0) next[y + cy]![x + cx] = colour;
  const kept = next.filter(row => row.some(cell => !cell));
  return { board: [...Array.from({ length: HIGH - kept.length }, () => Array<number>(WIDE).fill(0)), ...kept], lines: HIGH - kept.length };
}

/** How good the best place for a piece is: full lines are good; height and covered holes are bad. */
export function bestPlace(board: Board, piece: number): number {
  let best = -Infinity;
  for (let turns = 0; turns < 4; turns++) {
    const cells = turned(piece, turns);
    for (let x = -2; x < WIDE; x++) {
      let y = -2;
      if (!fits(board, cells, x, y)) continue;
      while (fits(board, cells, x, y + 1)) y++;
      const after = land(board, cells, x, y, 1);
      let score = after.lines * 100;
      for (let column = 0; column < WIDE; column++) {
        const top = after.board.findIndex(row => row[column]);
        if (top < 0) continue;
        score -= (HIGH - top) * 2;
        for (let row = top; row < HIGH; row++) if (!after.board[row]![column]) score -= 12;
      }
      best = Math.max(best, score);
    }
  }
  return best;
}
/** Bastet's joke: usually hands out the piece you can use least. */
export function worstPiece(board: Board, roll = Math.random()): number {
  const ranked = PIECES.map((_, piece) => ({ piece, score: bestPlace(board, piece) + Math.random() })).sort((a, b) => a.score - b.score);
  const chances = [0.75, 0.92, 0.98, 0.99, 0.995, 0.999, 1];
  return ranked[chances.findIndex(chance => roll < chance)]?.piece ?? ranked[0]!.piece;
}

export const bastet: Tool = ctx => fullScreen(ctx, 'bastet', async (tty, draw) => {
  let best = 0;
  while (!ctx.signal?.aborted) {
    let board: Board = Array.from({ length: HIGH }, () => Array<number>(WIDE).fill(0));
    let piece = worstPiece(board), turns = 0, x = 3, y = -1, score = 0, lines = 0, over = false, paused = false;
    const draws = () => {
      const active = new Map<string, number>(), ghost = new Set<string>(), cells = turned(piece, turns);
      let floor = y;
      while (fits(board, cells, x, floor + 1)) floor++;
      for (const [cx, cy] of cells) { ghost.add(`${x + cx},${floor + cy}`); active.set(`${x + cx},${y + cy}`, PIECES[piece]!.colour); }
      const side = [paint('1;36', 'BASTET'), 'bastard tetris', '', `Score  ${score}`, `Best   ${best}`, `Lines  ${lines}`, `Level  ${Math.floor(lines / 10)}`, '',
        '← → move', '↑   turn', '↓   faster', 'Space drop', 'p   pause', 'q   quit', '', 'You usually get', 'the worst piece.', '', paint('1;33', over ? 'GAME OVER' : paused ? 'PAUSED' : ''), over ? 'Enter: again' : ''];
      draw(centre([...Array.from({ length: HIGH }, (_, row) => `${paint(90, '│')}${Array.from({ length: WIDE }, (_, column) => {
        const colour = board[row]![column] || active.get(`${column},${row}`);
        return colour ? paint(colour, '  ') : ghost.has(`${column},${row}`) && !over ? paint(90, '░░') : '  ';
      }).join('')}${paint(90, '│')}  ${side[row] ?? ''}`), paint(90, `└${'─'.repeat(WIDE * 2)}┘`)], tty.columns, tty.rows, 40));
    };
    let due = Date.now();
    const settle = () => {
      const landed = land(board, turned(piece, turns), x, y, PIECES[piece]!.colour);
      board = landed.board; lines += landed.lines; score += [0, 100, 300, 500, 800][landed.lines]!; best = Math.max(best, score);
      piece = worstPiece(board); turns = 0; x = 3; y = -1;
      over = !fits(board, turned(piece, 0), x, y);
    };
    for (;;) {
      draws();
      const pace = Math.max(90, 700 - Math.floor(lines / 10) * 70);
      const key = await tty.readKey(over || paused ? undefined : Math.max(1, due + pace - Date.now()));
      if (key === 'q' || key === 'esc' || (key === null && ctx.signal?.aborted)) return;
      if (over) { if (key === 'enter') break; continue; }
      if (key === 'p') { paused = !paused; due = Date.now(); continue; }
      if (paused) continue;
      const cells = turned(piece, turns);
      if ((key === 'left' || key === 'a' || key === 'h') && fits(board, cells, x - 1, y)) x--;
      else if ((key === 'right' || key === 'd' || key === 'l') && fits(board, cells, x + 1, y)) x++;
      else if (key === 'up' || key === 'w' || key === 'k') {
        // Next to a wall, a turn may push the piece one or two steps aside.
        const shift = [0, -1, 1, -2, 2].find(by => fits(board, turned(piece, turns + 1), x + by, y));
        if (shift !== undefined) { turns = (turns + 1) % 4; x += shift; }
      } else if (key === ' ') { while (fits(board, cells, x, y + 1)) { y++; score += 2; } settle(); due = Date.now(); }
      else if (key === 'down' || key === 's' || key === 'j') { if (fits(board, cells, x, y + 1)) { y++; score++; } else settle(); due = Date.now(); }
      if (!over && Date.now() - due >= pace) { due = Date.now(); if (fits(board, turned(piece, turns), x, y + 1)) y++; else settle(); }
    }
  }
});

const ALIENS = [['/oo\\', '\\oo/'], ['dOOb', 'qOOp'], ['{@@}', '(@@)']];
export const ninvaders: Tool = ctx => fullScreen(ctx, 'ninvaders', async (tty, draw) => {
  let score = 0, level = 1, lives = 3, best = 0;
  const wide = Math.max(46, Math.min(tty.columns - 4, 76)), high = Math.max(16, Math.min(tty.rows - 3, 26));
  interface Shot { x: number; y: number }
  const fresh = () => ({
    aliens: Array.from({ length: 40 }, (_, at) => ({ column: at % 10, row: Math.floor(at / 10) })), left: 2, top: 2, going: 1, ship: Math.floor(wide / 2) - 2,
    shots: [] as Shot[], bombs: [] as Shot[],
    shields: new Set(Array.from({ length: 4 }, (_, at) => Math.floor((at + 0.5) * wide / 4) - 3).flatMap(x => [0, 1, 2, 3, 4, 5].flatMap(dx => [0, 1].filter(dy => !(dy === 1 && dx > 1 && dx < 4)).map(dy => `${x + dx},${high - 5 + dy}`)))),
  });
  let world = fresh(), tick = 0, message = '';
  const draws = () => {
    const grid = Array.from({ length: high }, () => Array<string>(wide).fill(' '));
    const put = (x: number, y: number, text: string, colour: string) => [...text].forEach((char, at) => { if (grid[y]?.[x + at] !== undefined) grid[y]![x + at] = paint(colour, char); });
    for (const alien of world.aliens) put(world.left + alien.column * 5, world.top + alien.row * 2, ALIENS[alien.row % 3]![Math.floor(tick / 8) % 2]!, ['1;31', '1;33', '1;35', '1;36'][alien.row]!);
    for (const spot of world.shields) { const [x, y] = spot.split(',').map(Number); put(x!, y!, '#', '32'); }
    for (const shot of world.shots) put(shot.x, shot.y, '!', '1;37');
    for (const bomb of world.bombs) put(bomb.x, bomb.y, ':', '1;31');
    put(world.ship, high - 1, '/-^-\\', '1;34');
    if (message) put(Math.max(0, Math.floor((wide - message.length) / 2)), Math.floor(high / 2), message, '1;7');
    draw(centre([`${paint('1;36', 'nInvaders')}  Level ${level}  Score ${score}  Best ${best}  Lives ${lives}`, paint(90, `┌${'─'.repeat(wide)}┐`), ...grid.map(row => paint(90, '│') + row.join('') + paint(90, '│')), paint(90, '← → move   Space fire   p pause   q quit')], tty.columns, tty.rows, wide + 2));
  };
  const crash = () => {
    lives -= 1; world.bombs = []; best = Math.max(best, score);
    message = lives > 0 ? ' Ouch! Press Space ' : ' GAME OVER. Enter: again ';
  };
  while (!ctx.signal?.aborted) {
    draws();
    const began = Date.now();
    for (let left: number | undefined = 45; left === undefined || left > 0; left = message ? undefined : 45 - (Date.now() - began)) {
      const key = await tty.readKey(message ? undefined : left);
      if (key === 'q' || key === 'esc' || (key === null && ctx.signal?.aborted)) return;
      if (message) {
        if (message.includes('OVER') ? key !== 'enter' : key !== ' ' && key !== 'p') continue;
        if (message.includes('OVER')) { score = 0; level = 1; lives = 3; world = fresh(); }
        message = '';
        break;
      }
      if (key === null) break;
      if (key === 'left' || key === 'a' || key === 'h') world.ship = Math.max(0, world.ship - 2);
      else if (key === 'right' || key === 'd' || key === 'l') world.ship = Math.min(wide - 5, world.ship + 2);
      else if ((key === ' ' || key === 'up') && world.shots.length < 3) world.shots.push({ x: world.ship + 2, y: high - 2 });
      else if (key === 'p') message = ' Paused. Press Space ';
    }
    if (message) continue;
    tick += 1;
    const hit = (shot: Shot) => {
      if (world.shields.delete(`${shot.x},${shot.y}`)) return true;
      const at = world.aliens.findIndex(alien => shot.y === world.top + alien.row * 2 && shot.x >= world.left + alien.column * 5 && shot.x < world.left + alien.column * 5 + 4);
      if (at < 0) return false;
      score += (4 - world.aliens[at]!.row) * 10; best = Math.max(best, score); world.aliens.splice(at, 1);
      return true;
    };
    world.shots = world.shots.map(shot => ({ x: shot.x, y: shot.y - 1 })).filter(shot => shot.y >= 0 && !hit(shot));
    if (tick % 2 === 0) world.bombs = world.bombs.map(bomb => ({ x: bomb.x, y: bomb.y + 1 })).filter(bomb => bomb.y < high && !world.shields.delete(`${bomb.x},${bomb.y}`));
    if (world.bombs.some(bomb => bomb.y === high - 1 && bomb.x >= world.ship && bomb.x < world.ship + 5)) { crash(); continue; }
    if (tick % Math.max(2, Math.ceil(world.aliens.length / 4) - level + 1) === 0) {
      const columns = world.aliens.map(alien => alien.column), next = world.left + world.going;
      if (next + Math.min(...columns) * 5 < 0 || next + Math.max(...columns) * 5 + 4 > wide) { world.going *= -1; world.top += 1; } else world.left = next;
    }
    if (world.aliens.length && random(Math.max(8, 26 - level * 3)) === 0) {
      const from = world.aliens[random(world.aliens.length)]!;
      const lowest = world.aliens.filter(alien => alien.column === from.column).reduce((low, alien) => (alien.row > low.row ? alien : low));
      world.bombs.push({ x: world.left + lowest.column * 5 + 1, y: world.top + lowest.row * 2 + 1 });
    }
    if (world.aliens.some(alien => world.top + alien.row * 2 >= high - 2)) { lives = 1; crash(); }
    if (!world.aliens.length) { level += 1; const { ship } = world; world = { ...fresh(), ship, top: Math.min(5, 1 + level) }; }
  }
});
