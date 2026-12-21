// Folding paper around a box: the sheet as flat pieces between its fold lines, and where each point of a piece is in 3D.
// Sheet coordinates: s runs around the box, t along it, both from the middle of the sheet.
// World: x across the box, y up, z along it; the box stands on y = 0, centred. All in cm.
import type { BoxSheet } from './sheet';

export type P2 = [number, number];
export type P3 = [number, number, number];

/** Columns around the box, in the order of s. The lid is made of two wings; the right one ends on top. */
export type Column = 'lidLeft' | 'wallLeft' | 'floor' | 'wallRight' | 'lidRight';
const COLUMNS: Column[] = ['lidLeft', 'wallLeft', 'floor', 'wallRight', 'lidRight'];

export interface Piece {
  column: Column;
  /** Corners in sheet coordinates, all pieces wound the same way. */
  corners: P2[];
  /** Which end of the box it sticks out past: -1, 1, or 0 for the part along the box. */
  end: -1 | 0 | 1;
  /** Set on the triangles that fold under a flap when the side is tucked in. */
  gusset?: Gusset;
}

/** The box corner a triangle folds around: its place on the sheet, the way to the middle of the flap, the wall beside it. */
interface Gusset {
  s: number;
  toMiddle: 1 | -1;
  wall: 'wallLeft' | 'wallRight';
  /** The lid wing reaches past the middle; this is its scrap that folds with the far corner. */
  far: boolean;
}

/** `progress` counts steps: 0 is the bare sheet, each whole number is a finished step. */
export const STEP = { cut: 0, centre: 1, firstSide: 2, secondSide: 3, tuck: 4, topFlap: 5, bottomFlap: 6 } as const;
export const LAST_STEP = STEP.bottomFlap;

/** Fold lines around the box: edge, top fold, bottom fold, bottom fold, top fold, edge. */
export function foldLines(o: BoxSheet): number[] {
  const wall = o.width / 2;
  const top = wall + o.height;
  return [-o.around / 2, -top, -wall, wall, top, o.around / 2];
}

/** The part of a convex polygon where `f`, which is linear, is not negative. */
export function clip(corners: P2[], f: (p: P2) => number): P2[] {
  const out: P2[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= -1e-9) out.push(a);
    if ((fa > 1e-9 && fb < -1e-9) || (fa < -1e-9 && fb > 1e-9)) {
      const k = fa / (fa - fb);
      out.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
    }
  });
  return out;
}

export const areaOf = (c: P2[]): number => c.reduce((sum, [x, y], i) => sum + x * c[(i + 1) % c.length][1] - y * c[(i + 1) % c.length][0], 0) / 2;

/** The box corners at the two ends of a column's flap. Walls have none: they tuck in whole. */
function gussets(o: BoxSheet, column: Column): Gusset[] {
  const x = o.width / 2;
  const top = x + o.height;
  if (column === 'floor') return [{ s: x, toMiddle: -1, wall: 'wallRight', far: false }, { s: -x, toMiddle: 1, wall: 'wallLeft', far: false }];
  if (column === 'lidRight') return [{ s: top, toMiddle: 1, wall: 'wallRight', far: false }, { s: top + o.width, toMiddle: -1, wall: 'wallLeft', far: true }];
  if (column === 'lidLeft') return [{ s: -top, toMiddle: -1, wall: 'wallLeft', far: false }, { s: -top - o.width, toMiddle: 1, wall: 'wallRight', far: true }];
  return [];
}

export function pieces(o: BoxSheet): Piece[] {
  const s = foldLines(o);
  const t = [-o.along / 2, -o.length / 2, o.length / 2, o.along / 2];
  const out: Piece[] = [];
  COLUMNS.forEach((column, c) => {
    for (const end of [-1, 0, 1] as const) {
      const r = end + 1;
      let rest: P2[] = [[s[c], t[r]], [s[c + 1], t[r]], [s[c + 1], t[r + 1]], [s[c], t[r + 1]]];
      if (end !== 0)
        for (const gusset of gussets(o, column)) {
          // The 45° fold: as far from the corner along the box edge as out from the box.
          const f = ([ps, pt]: P2) => (ps - gusset.s) * gusset.toMiddle - (Math.abs(pt) - o.length / 2);
          const corners = clip(rest, (p) => -f(p));
          if (areaOf(corners) < 1e-9) continue;
          out.push({ column, end, gusset, corners });
          rest = clip(rest, f);
        }
      if (areaOf(rest) > 1e-9) out.push({ column, end, corners: rest });
    }
  });
  return out;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
/** How far the fold that runs from progress `from` to `to` has turned: 0 to 90°, in radians. */
export const turn = (progress: number, from: number, to: number) => (ease(clamp01((progress - from) / (to - from))) * Math.PI) / 2;

/** A column's flat cross-section: its hinge, the way s grows away from it, and the way into the box. */
interface Frame {
  hinge: P2;
  s0: number;
  dir: P2;
  inward: P2;
}

function frame(o: BoxSheet, column: Column, progress: number): Frame {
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
export const layerGap = (o: { length: number; width: number }): number => Math.max(o.length, o.width) * 0.0012;

/** Order of the layers on the end face, from the box outwards: [flap, its triangles]. */
const END_LAYER: Record<Column, [number, number]> = {
  wallLeft: [1, 1], wallRight: [1, 1], lidLeft: [3, 2], lidRight: [4, 3.5], floor: [6, 5],
};

const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export function place(o: BoxSheet, piece: Piece, [s, t]: P2, progress: number, gap = layerGap(o)): P3 {
  const { column, end, gusset } = piece;
  const f = frame(o, column, progress);
  const inward: P3 = [...f.inward, 0];
  /** A point of this column at the fold line, or anywhere along the box. */
  const along = (atS: number, z: number): P3 => {
    const d = atS - f.s0;
    return [f.hinge[0] + d * f.dir[0], f.hinge[1] + d * f.dir[1], z];
  };
  // The right wing lies over the left one.
  const lift = column === 'lidRight' ? gap * clamp01(progress - STEP.firstSide) : 0;
  if (end === 0) return add(along(s, t), inward, -lift);

  const z = (end * o.length) / 2;
  const out = Math.abs(t) - o.length / 2;
  const isWall = column === 'wallLeft' || column === 'wallRight';
  const tuck = turn(progress, STEP.secondSide, STEP.tuck);
  const flap = column === 'floor' ? turn(progress, STEP.topFlap, STEP.bottomFlap) : turn(progress, STEP.tuck, STEP.topFlap);
  const angle = isWall ? tuck : flap;
  /** The way out from the fold line, once the paper there has turned towards `into`. */
  const outward = (into: P3, a: number): P3 => [into[0] * Math.sin(a), into[1] * Math.sin(a), end * Math.cos(a)];
  const layer: P3 = [0, 0, end * gap * END_LAYER[column][gusset ? 1 : 0] * Math.sin(angle)];

  let at: P3;
  if (!gusset) {
    at = add(along(s, z), outward(inward, angle), out);
  } else {
    // A triangle between the box corner, a point moving with the wall and one moving with the flap.
    // Its size is right when a fold is finished; on the way there real paper would bend a little.
    const wallIn: P3 = [...frame(o, gusset.wall, progress).inward, 0];
    const fromCorner = (s - gusset.s) * gusset.toMiddle;
    const corner = along(gusset.s, z);
    const onFlap = add(along(gusset.s + gusset.toMiddle, z), outward(inward, angle));
    at = add(corner, outward(wallIn, tuck), out - fromCorner);
    at = add(at, add(onFlap, corner, -1), fromCorner);
    const under = column === 'lidRight' ? 0.5 : gusset.far ? 2 : 1;
    at = add(at, inward, gap * under * Math.sin(tuck) * Math.cos(angle));
  }
  return add(add(at, inward, -lift), layer);
}
