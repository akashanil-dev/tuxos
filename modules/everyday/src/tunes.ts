// Tunes as notes, played by the browser's own synthesiser: nothing to download and nothing to license.
// "E4" is a pitch, a number after ":" is its length in beats, and "-" is a rest.
export interface Tune { id: string; title: string; by: string; bpm: number; wave: OscillatorType; melody: string; bass: string }
export const TUNES: Tune[] = [
  { id: 'ode', title: 'Ode to Joy', by: 'Ludwig van Beethoven', bpm: 116, wave: 'triangle',
    melody: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:.5 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:.5 C4:2 D4 D4 E4 C4 D4 E4:.5 F4:.5 E4 C4 D4 E4:.5 F4:.5 E4 D4 C4 D4 G3:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:.5 C4:2',
    bass: 'C3:4 G2:4 C3:4 G2:4 C3:4 G2:4 C3:4 G2:2 C3:2 G2:4 G2:4 G2:4 A2:2 G2:2 C3:4 G2:4 C3:4 G2:2 C3:2' },
  { id: 'march', title: 'March of the Penguins', by: 'TuxOS', bpm: 132, wave: 'square',
    melody: 'C4 E4 G4 E4 F4 A4 G4:2 E4 G4 C5 G4 A4 F4 G4:2 C5 B4 A4 G4 F4 E4 D4:2 E4 F4 D4 B3 C4:2 -:2',
    bass: 'C3:2 G2:2 F2:2 C3:2 C3:2 E3:2 F2:2 C3:2 A2:2 E3:2 F2:2 G2:2 C3:2 G2:2 C3:2 C2:2' },
  { id: 'aurora', title: 'Aurora', by: 'TuxOS', bpm: 76, wave: 'sine',
    melody: 'A4:1.5 C5:.5 E5:2 D5:1.5 C5:.5 G4:2 F4:1.5 A4:.5 C5:2 B4:1 G4:1 E4:2 A4:1.5 C5:.5 E5:2 G5:1.5 E5:.5 D5:2 C5:1.5 B4:.5 A4:2 A4:4',
    bass: 'A2:4 G2:4 F2:4 E2:4 A2:4 G2:4 F2:2 E2:2 A2:4' },
];

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export interface Note { at: number; length: number; hertz: number }
/** Notes with their start and length in seconds, and the total length of the part. */
export function notesOf(part: string, bpm: number): { notes: Note[]; seconds: number } {
  let at = 0;
  const notes: Note[] = [];
  for (const token of part.split(' ')) {
    const [pitch = '-', beats = '1'] = token.split(':');
    const length = Number(beats) * 60 / bpm;
    if (pitch !== '-') notes.push({ at, length, hertz: 440 * 2 ** ((STEPS[pitch[0]!]! + (Number(pitch[1]) + 1) * 12 - 69) / 12) });
    at += length;
  }
  return { notes, seconds: at };
}
