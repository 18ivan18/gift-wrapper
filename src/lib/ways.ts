// The ways to wrap a gift that the page offers, best first.
import { cm, cmUp } from './format';
import { bottleSheet, boxFor, cylinderSheet, diagonalSheet, pouchSheet, sheetOptions, type Dims, type Settings, type Sheet } from './sheet';

export interface Way {
  /** Stands in links, so it must not change, and must differ from the shape's other ways. */
  id: string;
  name: string;
  sheet: Sheet;
  /** Why it is the best one, when that is not simply the least paper. */
  why?: string;
  /** What to know before picking it. */
  note?: string;
  /** What to do before wrapping. */
  first?: string;
}

/** Ways of a box are told apart by the side the tube runs along. */
export const TUBE = 'tube-';

/** What is gained by folding a box in diagonally instead of the best way. Lengths as the page shows them, rounded up. */
function diagonalNote(diagonal: Sheet, best: Sheet): string {
  if (!diagonal.fits) return 'Harder to fold.';
  const roll = Number(cmUp(best.cut)) - Number(cmUp(diagonal.cut));
  const paper = Math.ceil(best.area) - Math.ceil(diagonal.area);
  if (roll > 0) return `Uses ${cm(roll)} cm less roll than the best way, but is harder to fold.`;
  if (paper > 0) return `Uses ${paper} cm² less paper than the best way${roll < 0 ? `, but ${cm(-roll)} cm more roll` : ''}, and is harder to fold.`;
  return 'Harder to fold, and saves no paper on this box.';
}

/**
 * Diagonal always comes last. It is harder to fold, and it never helps on a roll too narrow for the tubes:
 * whatever the box, one of its tubes fits on a narrower roll (checked in diagonal.test.ts).
 */
export function boxWays(size: Dims, s: Settings): Way[] {
  const tubes = sheetOptions(size, s).map((sheet): Way => ({ id: TUBE + sheet.length, name: `Tube along the ${cm(sheet.length)} cm side`, sheet }));
  const sheet = diagonalSheet(size, s);
  return sheet ? [...tubes, { id: 'diagonal', name: 'Diagonal, corners folded in', sheet, note: diagonalNote(sheet, tubes[0].sheet) }] : tubes;
}

export const cylinderWays = (diameter: number, length: number, s: Settings): Way[] => [{ id: 'roll', name: 'Rolled up', sheet: cylinderSheet(diameter, length, s) }];
export const bottleWays = (diameter: number, height: number, s: Settings): Way[] => [{ id: 'gather', name: 'Gathered at the neck', sheet: bottleSheet(diameter, height, s) }];

/** A rule of thumb: up to a third as thick as it is wide, something soft still lies flat in a pouch. Thicker, it makes a lumpy one. */
export function suitsPouch(size: Dims): boolean {
  const [, wide, thick] = [...size].sort((a, b) => b - a);
  return 3 * thick <= wide + 1e-9;
}

export function softWays(size: Dims, s: Settings): Way[] {
  const flat = suitsPouch(size);
  const inside = boxFor(size);
  const box = `a box of about ${inside.join(' × ')} cm`;
  const ways: Way[] = [
    { id: 'pouch', name: 'Paper pouch', sheet: pouchSheet(size, s), why: 'It is flat, so it slides into a pouch and stays neat.' },
    { id: 'box', name: `In ${box}`, sheet: sheetOptions(inside, s)[0], why: 'It is thick for its width, so a box gives it straight sides.', first: `Put it in ${box} and wrap that.` },
  ];
  return flat ? ways : ways.reverse();
}
