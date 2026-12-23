// The letters of FIGlet's "standard" font. Each sheet is a line of characters, then six rows with the letters
// side by side, separated by '@'. '¬' stands for a backquote, which can't appear inside this kind of string.
const SHEETS = String.raw`
ABCDEFGH
    _    @ ____  @  ____ @ ____  @ _____ @ _____ @  ____ @ _   _ 
   / \   @| __ ) @ / ___|@|  _ \ @| ____|@|  ___|@ / ___|@| | | |
  / _ \  @|  _ \ @| |    @| | | |@|  _|  @| |_   @| |  _ @| |_| |
 / ___ \ @| |_) |@| |___ @| |_| |@| |___ @|  _|  @| |_| |@|  _  |
/_/   \_\@|____/ @ \____|@|____/ @|_____|@|_|    @ \____|@|_| |_|
         @       @       @       @       @       @       @       
IJKLMNOP
 ___ @     _ @ _  __@ _     @ __  __ @ _   _ @  ___  @ ____  
|_ _|@    | |@| |/ /@| |    @|  \/  |@| \ | |@ / _ \ @|  _ \ 
 | | @ _  | |@| ' / @| |    @| |\/| |@|  \| |@| | | |@| |_) |
 | | @| |_| |@| . \ @| |___ @| |  | |@| |\  |@| |_| |@|  __/ 
|___|@ \___/ @|_|\_\@|_____|@|_|  |_|@|_| \_|@ \___/ @|_|    
     @       @      @       @        @       @       @       
QRSTUV
  ___  @ ____  @ ____  @ _____ @ _   _ @__     __
 / _ \ @|  _ \ @/ ___| @|_   _|@| | | |@\ \   / /
| | | |@| |_) |@\___ \ @  | |  @| | | |@ \ \ / / 
| |_| |@|  _ < @ ___) |@  | |  @| |_| |@  \ V /  
 \__\_\@|_| \_\@|____/ @  |_|  @ \___/ @   \_/   
       @       @       @       @       @         
WXYZ
__        __@__  __@__   __@ _____
\ \      / /@\ \/ /@\ \ / /@|__  /
 \ \ /\ / / @ \  / @ \ V / @  / / 
  \ V  V /  @ /  \ @  | |  @ / /_ 
   \_/\_/   @/_/\_\@  |_|  @/____|
            @      @       @      
abcdefgh
       @ _     @      @     _ @      @  __ @       @ _     
  __ _ @| |__  @  ___ @  __| |@  ___ @ / _|@  __ _ @| |__  
 / _¬ |@| '_ \ @ / __|@ / _¬ |@ / _ \@| |_ @ / _¬ |@| '_ \ 
| (_| |@| |_) |@| (__ @| (_| |@|  __/@|  _|@| (_| |@| | | |
 \__,_|@|_.__/ @ \___|@ \__,_|@ \___|@|_|  @ \__, |@|_| |_|
       @       @      @       @      @     @ |___/ @       
ijklmnop
 _ @   _ @ _    @ _ @           @       @       @       
(_)@  (_)@| | __@| |@ _ __ ___  @ _ __  @  ___  @ _ __  
| |@  | |@| |/ /@| |@| '_ ¬ _ \ @| '_ \ @ / _ \ @| '_ \ 
| |@  | |@|   < @| |@| | | | | |@| | | |@| (_) |@| |_) |
|_|@ _/ |@|_|\_\@|_|@|_| |_| |_|@|_| |_|@ \___/ @| .__/ 
   @|__/ @      @   @           @       @       @|_|    
qrstuv
       @      @     @ _   @       @       
  __ _ @ _ __ @ ___ @| |_ @ _   _ @__   __
 / _¬ |@| '__|@/ __|@| __|@| | | |@\ \ / /
| (_| |@| |   @\__ \@| |_ @| |_| |@ \ V / 
 \__, |@|_|   @|___/@ \__|@ \__,_|@  \_/  
    |_|@      @     @     @       @       
wxyz
          @      @       @     
__      __@__  __@ _   _ @ ____
\ \ /\ / /@\ \/ /@| | | |@|_  /
 \ V  V / @ >  < @| |_| |@ / / 
  \_/\_/  @/_/\_\@ \__, |@/___|
          @      @ |___/ @     
0123456789
  ___  @ _ @ ____  @ _____ @ _  _   @ ____  @  __   @ _____ @  ___  @  ___  
 / _ \ @/ |@|___ \ @|___ / @| || |  @| ___| @ / /_  @|___  |@ ( _ ) @ / _ \ 
| | | |@| |@  __) |@  |_ \ @| || |_ @|___ \ @| '_ \ @   / / @ / _ \ @| (_) |
| |_| |@| |@ / __/ @ ___) |@|__   _|@ ___) |@| (_) |@  / /  @| (_) |@ \__, |
 \___/ @|_|@|_____|@|____/ @   |_|  @|____/ @ \___/ @ /_/   @ \___/ @   /_/ 
       @   @       @       @        @       @       @       @       @       
!?.,:;'"-+=/_()#*&
 _ @ ___ @   @   @   @   @ _ @ _ _ @       @       @       @    __@       @  __@__  @   _  _   @      @  ___   
| |@|__ \@   @   @ _ @ _ @( )@( | )@       @   _   @ _____ @   / /@       @ / /@\ \ @ _| || |_ @__/\__@ ( _ )  
| |@  / /@   @   @(_)@(_)@|/ @ V V @ _____ @ _| |_ @|_____|@  / / @       @| | @ | |@|_  ..  _|@\    /@ / _ \/\
|_|@ |_| @ _ @ _ @ _ @ _ @   @     @|_____|@|_   _|@|_____|@ / /  @       @| | @ | |@|_      _|@/_  _\@| (_>  <
(_)@ (_) @(_)@( )@(_)@( )@   @     @       @  |_|  @       @/_/   @ _____ @| | @ | |@  |_||_|  @  \/  @ \___/\/
   @     @   @|/ @   @|/ @   @     @       @       @       @      @|_____|@ \_\@/_/ @          @      @        
`;

export type Font = Map<string, string[]>;

let standard: Font | undefined;
export function standardFont(): Font {
  if (standard) return standard;
  standard = new Map([[' ', Array<string>(6).fill('$$')]]);
  const rows = SHEETS.slice(1, -1).replace(/¬/g, '`').split('\n');
  for (let at = 0; at < rows.length; at += 7) {
    const cells = rows.slice(at + 1, at + 7).map(row => row.split('@'));
    cells[0]!.forEach((_, index) => standard!.set(rows[at]![index]!, cells.map(row => row[index]!)));
  }
  return standard;
}

/** Three-line letters made of box-drawing characters, in the style of toilet's "future" font. */
const FUTURE = `
ABCDEFGHIJKLM
┏━┓ ┏┓  ┏━╸ ╺┳┓ ┏━╸ ┏━╸ ┏━╸ ╻ ╻ ╻  ┏┓ ╻┏  ╻   ┏┳┓
┣━┫ ┣┻┓ ┃    ┃┃ ┣╸  ┣╸  ┃╺┓ ┣━┫ ┃   ┃ ┣┻┓ ┃   ┃┃┃
╹ ╹ ┗━┛ ┗━╸ ╺┻┛ ┗━╸ ╹   ┗━┛ ╹ ╹ ╹ ┗━┛ ╹ ╹ ┗━╸ ╹ ╹
NOPQRSTUVWXYZ
┏┓╻ ┏━┓ ┏━┓ ┏━┓ ┏━┓ ┏━┓ ╺┳╸ ╻ ╻ ╻ ╻ ╻ ╻ ╻ ╻ ╻ ╻ ╺━┓
┃┗┫ ┃ ┃ ┣━┛ ┃┓┃ ┣┳┛ ┗━┓  ┃  ┃ ┃ ┃┏┛ ┃╻┃ ┏╋┛ ┗┳┛ ┏━┛
╹ ╹ ┗━┛ ╹   ┗┻┛ ╹┗╸ ┗━┛  ╹  ┗━┛ ┗┛  ┗┻┛ ╹ ╹  ╹  ┗━╸
0123456789
┏━┓ ╺┓  ┏━┓ ┏━┓ ╻ ╻ ┏━╸ ┏━┓ ┏━┓ ┏━┓ ┏━┓
┃┃┃  ┃  ┏━┛ ╺━┫ ┗━┫ ┗━┓ ┣━┓   ┃ ┣━┫ ┗━┫
┗━┛ ╺┻╸ ┗━╸ ┗━┛   ╹ ┗━┛ ┗━┛   ╹ ┗━┛ ┗━┛
`;
const NARROW: Record<string, string[]> = { I: ['╻', '┃', '╹'], '!': ['╻', '╹', '╹'], '.': [' ', ' ', '╹'], ',': [' ', ' ', '┛'], "'": ['╹', ' ', ' '], '-': ['  ', '╺╸', '  '], ':': ['╻', ' ', '╹'], '?': ['┏━┓', ' ┏┛', ' ╹ '], ' ': ['$$', '$$', '$$'] };
let future: Font | undefined;
export function futureFont(): Font {
  if (future) return future;
  future = new Map();
  const rows = FUTURE.slice(1, -1).split('\n');
  for (let at = 0; at < rows.length; at += 4) {
    let column = 0;
    for (const char of rows[at]!) {
      const size = char === 'I' ? 1 : 3;
      if (!NARROW[char]) future.set(char, rows.slice(at + 1, at + 4).map(row => [...row].slice(column, column + size).join('').padEnd(size)));
      column += size + 1;
    }
  }
  for (const [char, glyph] of Object.entries(NARROW)) future.set(char, glyph);
  for (const [char, glyph] of [...future]) if (/[A-Z]/.test(char)) future.set(char.toLowerCase(), glyph);
  return future;
}

const PAIRS = ['[]', '][', '{}', '}{', '()', ')('];
const RANKS = ['|', '/\\', '[]', '{}', '()', '<>'];

/** What two touching characters become when letters are pushed together, or undefined when they can't share a place. */
function smush(left: string, right: string): string | undefined {
  if (left === ' ') return right;
  if (right === ' ') return left;
  if (left === '$' || right === '$') return undefined;
  if (left === right) return left;
  if (left === '_' && '|/\\[]{}()<>'.includes(right)) return right;
  if (right === '_' && '|/\\[]{}()<>'.includes(left)) return left;
  const a = RANKS.findIndex(rank => rank.includes(left)), b = RANKS.findIndex(rank => rank.includes(right));
  if (a >= 0 && b >= 0 && a !== b) return a > b ? left : right;
  return PAIRS.includes(left + right) ? '|' : undefined;
}

/** Sets one line of text, sliding each letter as far left as it goes. */
export function letters(text: string, font: Font, squeeze = true): string[] {
  const height = font.get(' ')!.length;
  let rows = Array<string>(height).fill('');
  for (const char of text) {
    const glyph = font.get(char) ?? font.get(' ')!;
    const size = rows[0]!.length, wide = glyph[0]!.length;
    let overlap = 0;
    if (squeeze && size) {
      overlap = Math.min(...rows.map((row, index) => {
        const end = row.trimEnd().length - 1, start = glyph[index]!.search(/\S/);
        if (start < 0) return wide + size;
        const room = size - 1 - end + start;
        return room + (end < 0 || smush(row[end]!, glyph[index]![start]!) !== undefined ? 1 : 0);
      }), size, wide);
    }
    rows = rows.map((row, index) => row.slice(0, size - overlap)
      + [...glyph[index]!.slice(0, overlap)].map((next, at) => smush(row[size - overlap + at]!, next) ?? next).join('') + glyph[index]!.slice(overlap));
    if (!squeeze) rows = rows.map(row => `${row} `);
  }
  return rows.map(row => row.replace(/\$/g, ' '));
}

/** Text of any length: wraps between words at `columns`. */
export function banner(text: string, font: Font, columns: number, squeeze = true): string[][] {
  const blocks: string[][] = [];
  for (const line of text.split('\n')) {
    let current = '';
    for (const word of line.split(/\s+/).filter(Boolean)) {
      const next = current ? `${current} ${word}` : word;
      if (current && letters(next, font, squeeze)[0]!.length > columns) { blocks.push(letters(current, font, squeeze)); current = word; } else current = next;
    }
    blocks.push(letters(current, font, squeeze));
  }
  return blocks;
}
