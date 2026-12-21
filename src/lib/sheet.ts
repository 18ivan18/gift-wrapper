// How much paper a gift needs: a tube around it, then folded ends (box) or pleated ends (cylinder).
// All lengths are in cm.

export type Dims = [number, number, number];

export interface Settings {
  rollWidth: number;
  /** How far the two edges of the tube overlap. */
  seam: number;
  /** How far each end flap reaches past the middle of the end face. */
  endOverlap: number;
}

/** What every sheet has, whatever it wraps. */
interface Cut {
  /** The side of the gift the tube runs along. */
  length: number;
  seam: number;
  /** How far the paper sticks out past each end of the gift. */
  flap: number;
  /** Sheet size around the gift and along it. */
  around: number;
  along: number;
  area: number;
  /** Which sheet side lies across the roll, and how much roll that uses. */
  across: 'around' | 'along';
  cut: number;
  fits: boolean;
}

export interface BoxSheet extends Cut {
  shape: 'box';
  /** The longer and the shorter side of the end face. The box lies on its length x width face. */
  width: number;
  height: number;
}

export interface CylinderSheet extends Cut {
  shape: 'cylinder';
  diameter: number;
}

export type Sheet = BoxSheet | CylinderSheet;

/** Puts across the roll whichever side fits and leaves the shorter cut. */
function layOut(around: number, along: number, rollWidth: number) {
  const longer = around >= along ? 'around' : 'along';
  const shorter = longer === 'around' ? 'along' : 'around';
  const across: Cut['across'] = Math.max(around, along) <= rollWidth ? longer : shorter;
  return { around, along, area: around * along, across, cut: across === 'around' ? along : around, fits: Math.min(around, along) <= rollWidth };
}

/**
 * The flap must reach the middle of the end face (height / 2). The overlap past it is limited twice:
 * past `height` it would stick out over the far edge, and past `width / 2` the 45° folds
 * coming from the two sides would run into each other.
 */
export function flapDepth(width: number, height: number, endOverlap: number): number {
  return Math.min(height / 2 + endOverlap, height, width / 2);
}

function sheetFor(length: number, e1: number, e2: number, s: Settings): BoxSheet {
  const width = Math.max(e1, e2);
  const height = Math.min(e1, e2);
  const seam = Math.min(s.seam, width);
  const flap = flapDepth(width, height, s.endOverlap);
  return { shape: 'box', length, width, height, seam, flap, ...layOut(2 * (width + height) + seam, length + 2 * flap, s.rollWidth) };
}

/** Pleats around each end of a cylinder. The paper is modelled as a tube with this many flat sides. */
export const PLEATS = 24;

/** The flap reaches the middle of the round end and `endOverlap` past it, but never beyond the far edge. */
export function cylinderSheet(diameter: number, length: number, s: Settings): CylinderSheet {
  const around = Math.PI * diameter;
  const seam = Math.min(s.seam, around / 2);
  const acrossEnd = around / PLEATS / Math.tan(Math.PI / PLEATS); // between two opposite flat sides
  const flap = Math.min(diameter / 2 + s.endOverlap, acrossEnd);
  return { shape: 'cylinder', length, diameter, seam, flap, ...layOut(around + seam, length + 2 * flap, s.rollWidth) };
}

export const acrossSize = (o: Sheet): number => (o.across === 'around' ? o.around : o.along);

/** One sheet per different box side, best first: those that fit, by roll used, then by area. */
export function sheetOptions([x, y, z]: Dims, s: Settings): BoxSheet[] {
  const all = [sheetFor(x, y, z, s), sheetFor(y, x, z, s), sheetFor(z, x, y, s)];
  const unique = all.filter((o, i) => all.findIndex((other) => other.length === o.length) === i);
  return unique.sort((a, b) => {
    if (a.fits !== b.fits) return a.fits ? -1 : 1;
    if (!a.fits) return acrossSize(a) - acrossSize(b); // nothing fits: least roll width needed
    return a.cut - b.cut || a.area - b.area;
  });
}

export const boxArea = ([x, y, z]: Dims): number => 2 * (x * y + y * z + x * z);
export const cylinderArea = (diameter: number, length: number): number => Math.PI * diameter * (diameter / 2 + length);
