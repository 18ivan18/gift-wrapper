// The sheet as flat pieces between its fold lines, and where each point of a piece is in 3D.
// Sheet coordinates: s runs around the box, t along it, both from the middle of the sheet.
// World: x across the box, y up, z along it; the box stands on y = 0, centred. All in cm.
import type { Sheet } from './sheet';

export type P2 = [number, number];
export type P3 = [number, number, number];

/** Columns around the box, in the order of s. The lid is made of two wings; the right one ends on top. */
export type Column = 'lidLeft' | 'wallLeft' | 'floor' | 'wallRight' | 'lidRight';
const COLUMNS: Column[] = ['lidLeft', 'wallLeft', 'floor', 'wallRight', 'lidRight'];

export interface Piece {
  column: Column;
  /** Corners in sheet coordinates, all pieces wound the same way. */
  corners: P2[];
}

/** `progress` counts steps: 0 is the bare sheet, each whole number is a finished step. */
export const STEP = { cut: 0, centre: 1, firstSide: 2, secondSide: 3 } as const;
export const LAST_STEP = STEP.secondSide;

/** Fold lines around the box: edge, top fold, bottom fold, bottom fold, top fold, edge. */
export function foldLines(o: Sheet): number[] {
  const wall = o.width / 2;
  const top = wall + o.height;
  return [-o.around / 2, -top, -wall, wall, top, o.around / 2];
}

export function pieces(o: Sheet): Piece[] {
  const s = foldLines(o);
  const t = [-o.along / 2, -o.length / 2, o.length / 2, o.along / 2];
  const out: Piece[] = [];
  COLUMNS.forEach((column, c) => {
    for (let r = 0; r < 3; r++)
      out.push({ column, corners: [[s[c], t[r]], [s[c + 1], t[r]], [s[c + 1], t[r + 1]], [s[c], t[r + 1]]] });
  });
  return out;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
/** How far the fold that runs from progress `from` to `to` has turned: 0 to 90°, in radians. */
const turn = (progress: number, from: number, to: number) => (ease(clamp01((progress - from) / (to - from))) * Math.PI) / 2;

/** A column's flat cross-section: its hinge, the way s grows away from it, and the way into the box. */
interface Frame {
  hinge: P2;
  s0: number;
  dir: P2;
  inward: P2;
}

function frame(o: Sheet, column: Column, progress: number): Frame {
  if (column === 'floor') return { hinge: [0, 0], s0: 0, dir: [1, 0], inward: [0, 1] };
  const left = column === 'wallLeft' || column === 'lidLeft';
  const start = left ? STEP.centre : STEP.firstSide;
  // The wall first, then the lid: together, the wing would cut through the box.
  const wall = turn(progress, start, start + 0.5);
  const lid = turn(progress, start + 0.5, start + 1);
  const x = o.width / 2;
  const isWall = column === 'wallLeft' || column === 'wallRight';
  const angle = isWall ? wall : wall + lid;
  const hinge: P2 = isWall ? [x, 0] : [x + o.height * Math.cos(wall), o.height * Math.sin(wall)];
  const m = left ? -1 : 1; // the left side is the right one mirrored
  return {
    hinge: [m * hinge[0], hinge[1]],
    s0: m * (isWall ? x : x + o.height),
    dir: [Math.cos(angle), m * Math.sin(angle)],
    inward: [-m * Math.sin(angle), Math.cos(angle)],
  };
}

/** Space between layers of paper, so they do not flicker through each other. */
export const layerGap = (o: Sheet): number => Math.max(o.length, o.width) * 0.0012;

export function place(o: Sheet, piece: Piece, [s, t]: P2, progress: number, gap = layerGap(o)): P3 {
  const f = frame(o, piece.column, progress);
  const d = s - f.s0;
  // The right wing lies over the left one.
  const lift = piece.column === 'lidRight' ? gap * clamp01(progress - STEP.firstSide) : 0;
  return [f.hinge[0] + d * f.dir[0] - lift * f.inward[0], f.hinge[1] + d * f.dir[1] - lift * f.inward[1], t];
}
