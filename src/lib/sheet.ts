// How much paper a box needs, for the classic wrap: a tube around the box, then folded ends.
// All lengths are in cm.

export type Dims = [number, number, number];

export interface Settings {
  rollWidth: number;
  /** How far the two edges of the tube overlap. */
  seam: number;
  /** How far each end flap reaches past the middle of the end face. */
  endOverlap: number;
}

export interface Sheet {
  /** The box side the tube runs along. */
  length: number;
  /** The longer and the shorter side of the end face. The box lies on its length x width face. */
  width: number;
  height: number;
  seam: number;
  /** How far the paper sticks out past each end of the box. */
  flap: number;
  /** Sheet size around the box and along it. */
  around: number;
  along: number;
  area: number;
  /** Which sheet side lies across the roll, and how much roll that uses. */
  across: 'around' | 'along';
  cut: number;
  fits: boolean;
}

/**
 * The flap must reach the middle of the end face (height / 2). The overlap past it is limited twice:
 * past `height` it would stick out over the far edge, and past `width / 2` the 45° folds
 * coming from the two sides would run into each other.
 */
export function flapDepth(width: number, height: number, endOverlap: number): number {
  return Math.min(height / 2 + endOverlap, height, width / 2);
}

function sheetFor(length: number, e1: number, e2: number, s: Settings): Sheet {
  const width = Math.max(e1, e2);
  const height = Math.min(e1, e2);
  const seam = Math.min(s.seam, width);
  const flap = flapDepth(width, height, s.endOverlap);
  const around = 2 * (width + height) + seam;
  const along = length + 2 * flap;
  // Put across the roll whichever side fits and leaves the shorter cut.
  const longer = around >= along ? 'around' : 'along';
  const shorter = longer === 'around' ? 'along' : 'around';
  const across = Math.max(around, along) <= s.rollWidth ? longer : shorter;
  return {
    length, width, height, seam, flap, around, along,
    area: around * along,
    across,
    cut: across === 'around' ? along : around,
    fits: Math.min(around, along) <= s.rollWidth,
  };
}

export const acrossSize = (o: Sheet): number => (o.across === 'around' ? o.around : o.along);

/** One sheet per different box side, best first: those that fit, by roll used, then by area. */
export function sheetOptions([x, y, z]: Dims, s: Settings): Sheet[] {
  const all = [sheetFor(x, y, z, s), sheetFor(y, x, z, s), sheetFor(z, x, y, s)];
  const unique = all.filter((o, i) => all.findIndex((other) => other.length === o.length) === i);
  return unique.sort((a, b) => {
    if (a.fits !== b.fits) return a.fits ? -1 : 1;
    if (!a.fits) return acrossSize(a) - acrossSize(b); // nothing fits: least roll width needed
    return a.cut - b.cut || a.area - b.area;
  });
}

export const boxArea = ([x, y, z]: Dims): number => 2 * (x * y + y * z + x * z);
