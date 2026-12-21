// The ways to wrap a gift that the page offers, best first.
import { cm } from './format';
import { bottleSheet, boxFor, cylinderSheet, pouchSheet, sheetOptions, type Dims, type Settings, type Sheet } from './sheet';

export interface Way {
  /** Stands in links, so it must not change, and must differ from the shape's other ways. */
  id: string;
  name: string;
  sheet: Sheet;
  /** Why it is the best one, when that is not simply the least paper. */
  why?: string;
  /** What to do before wrapping. */
  first?: string;
}

/** Ways of a box are told apart by the side the tube runs along. */
export const TUBE = 'tube-';

export const boxWays = (size: Dims, s: Settings): Way[] =>
  sheetOptions(size, s).map((sheet) => ({ id: TUBE + sheet.length, name: `Tube along the ${cm(sheet.length)} cm side`, sheet }));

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
