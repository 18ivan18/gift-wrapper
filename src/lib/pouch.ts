// A paper pouch for something soft: both sides of the sheet folded over into a flat tube, the bottom folded up,
// the item slid in and the top folded over. Until it is filled every fold is exact.
// Sheet and world coordinates are those of fold.ts; the pouch opens towards +z, its seam is on top.
import type { P2, P3 } from './fold';
import type { Pose } from './roll';
import type { PouchSheet } from './sheet';

/** `progress` counts steps, as in fold.ts. */
export const POUCH_STEP = { cut: 0, firstSide: 1, secondSide: 2, bottom: 3, fill: 4, close: 5 } as const;
export const LAST_POUCH_STEP = POUCH_STEP.close;

/** The front lies on the table; the two sides are folded over it, the right one last. */
type Column = 'left' | 'front' | 'right';
/** Order of the layers, from the table up. */
const LAYER: Record<Column, number> = { front: 0, left: 1, right: 2 };
/** A folded end lies upside down on the others: its front ends up on top, as this layer. */
const TOP_LAYER = 5;

export interface PouchPiece {
  column: Column;
  /** Which end it folds over with: -1 the bottom, 1 the top, 0 for the pouch itself. */
  end: -1 | 0 | 1;
  corners: P2[];
  /** Its edges on a fold or on the edge of the sheet. */
  lines: [P2, P2][];
  /** Those of them that get covered by other paper, and when. */
  covered: { lines: [P2, P2][]; from: number };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
/** How far something that lasts from progress `from` to `to` has got, 0 to 1. */
const done = (progress: number, from: number, to: number) => ease(clamp01((progress - from) / (to - from)));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Half the inside height of the filled pouch: the item and a little air. */
const halfHeight = (o: PouchSheet) => o.item[2] / 2 + 0.25;

/** Evenly spaced numbers from `from` to `to`, without the last. */
const spread = (from: number, to: number, count: number) => Array.from({ length: count }, (_, i) => mix(from, to, i / count));
/** These numbers and their negatives, in order, without repeats. */
const mirrored = (half: number[]) => [...half, ...half.map((v) => -v)].sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1] > 1e-6);

/** The sheet as a grid, fine where the filled pouch is round. Layers that end up on each other share their grid, so they cannot cut through each other. */
export function pouchPieces(o: PouchSheet): PouchPiece[] {
  const side = o.width / 2;
  const flat = side - (Math.PI / 2) * halfHeight(o);
  const xs = mirrored([...spread(0, flat, 4), ...spread(flat, side, 6), side, o.seam / 2]);
  const ends = o.length / 2;
  const ts = mirrored([...spread(0, ends - o.flap, 12), ...spread(ends - o.flap, ends, 6), ...spread(ends, ends + o.flap, 6), ends + o.flap]);
  const columns: [Column, number[]][] = [
    ['left', xs.filter((x) => x <= o.seam / 2 + 1e-6).map((x) => -o.width - x).reverse()],
    ['front', xs],
    ['right', xs.filter((x) => x >= -o.seam / 2 - 1e-6).map((x) => o.width - x).reverse()],
  ];
  const onLine = (v: number, lines: number[]) => lines.some((l) => Math.abs(Math.abs(v) - l) < 1e-6);
  return columns.flatMap(([column, ss]) => ss.slice(1).flatMap((s1, i) => ts.slice(1).map((t1, j): PouchPiece => {
    const [s0, t0] = [ss[i], ts[j]];
    const middle = (t0 + t1) / 2;
    const corners: P2[] = [[s0, t0], [s1, t0], [s1, t1], [s0, t1]];
    const lines = corners.map((a, k): [P2, P2] => [a, corners[(k + 1) % 4]])
      .filter(([a, b]) => (a[0] === b[0] ? onLine(a[0], [side, o.around / 2]) : onLine(a[1], [ends, ends + o.flap])));
    const end = Math.abs(middle) < ends ? 0 : middle < 0 ? -1 : 1;
    // Under the right side, or under an end that is folded over: the edges of the two sides, though not the folds beside them.
    const edge = (l: [P2, P2]) => column !== 'front' && !l.every(([s]) => onLine(s, [side])) && !l.every(([, t]) => onLine(t, [ends]));
    const byEnd = Math.abs(middle) > ends - o.flap ? (middle < 0 ? POUCH_STEP.bottom : POUCH_STEP.close) - 0.1 : Infinity;
    const inSeam = column === 'left' && (s0 + s1) / 2 < o.seam - o.around / 2;
    const from = inSeam ? POUCH_STEP.secondSide : byEnd;
    // The view cuts a piece in two from its first corner. Starting nearest to the folds cuts all layers the same way.
    const far = ([s, t]: P2) => -Math.abs(Math.abs(s) - side) - Math.abs(Math.abs(t) - ends);
    const first = corners.reduce((best, c, k) => (far(c) > far(corners[best]) + 1e-9 ? k : best), 0);
    return { column, end, corners: [...corners.slice(first), ...corners.slice(0, first)], lines: lines.filter((l) => !edge(l)), covered: { lines: lines.filter(edge), from } };
  })));
}

/** Half the height of the pouch and the way it runs, at some distance from its middle measured on the paper. */
interface Rise {
  z: number;
  height: number;
  dir: P2;
}

/** From `height` in the middle down to nothing at the fold (`closed` = 1), or straight out to an open end (0).
 *  The end comes nearer as the paper rises, so its length stays the same. */
function rise(half: number, height: number, closed: number, bluntness: number): (d: number) => Rise {
  const COUNT = 120;
  const at = (i: number) => height * (1 - closed * (i / COUNT) ** bluntness);
  const lengths = (reach: number) => {
    const sums = [0];
    for (let i = 1; i <= COUNT; i++) sums.push(sums[i - 1] + Math.hypot(reach / COUNT, at(i) - at(i - 1)));
    return sums;
  };
  let [near, reach] = [0, half];
  if (height * closed > 0)
    for (let i = 0; i < 40; i++) {
      const middle = (near + reach) / 2;
      if (lengths(middle)[COUNT] > half) reach = middle;
      else near = middle;
    }
  const sums = lengths(reach);
  return (d) => {
    if (d >= half) return { z: reach + d - half, height: at(COUNT), dir: [1, 0] };
    let i = 1;
    while (i < COUNT && sums[i] < d) i++;
    const step = sums[i] - sums[i - 1];
    const k = (d - sums[i - 1]) / step;
    return { z: (reach * (i - 1 + k)) / COUNT, height: mix(at(i - 1), at(i), k), dir: [reach / COUNT / step, (at(i) - at(i - 1)) / step] };
  };
}

/**
 * Where the paper is at one moment. Flat folding is exact. The bulge of the filled pouch is approximate: across, the paper keeps
 * its exact width, as two flat layers joined by half circles, and its middle keeps its exact length. Near the corners real paper
 * crumples; here it comes out too short instead, by a quarter for a sweater. Nowhere is it stretched by more than 5%.
 */
export function pouchFolder(o: PouchSheet, progress: number, gap = Math.max(o.width, o.length) * 0.0012): (piece: PouchPiece, p: P2) => P3 {
  const side = o.width / 2;
  const half = o.length / 2;
  const sides = { left: done(progress, POUCH_STEP.cut, POUCH_STEP.firstSide), front: 1, right: done(progress, POUCH_STEP.firstSide, POUCH_STEP.secondSide) };
  const height = halfHeight(o) * done(progress, POUCH_STEP.bottom, POUCH_STEP.bottom + 0.3);
  // A long pouch does not get thin until near its ends.
  const bluntness = Math.max(4, (0.7 * half) / halfHeight(o));
  const bottom = { fold: done(progress, POUCH_STEP.secondSide, POUCH_STEP.bottom), rise: rise(half, height, 1, bluntness) };
  // The opening is pressed flat first, then folded over.
  const top = { fold: done(progress, POUCH_STEP.fill + 0.5, POUCH_STEP.close), rise: rise(half, height, done(progress, POUCH_STEP.fill, POUCH_STEP.fill + 0.5), bluntness) };

  /** A point of the tube, `x` across it when flat, and the way out of the pouch there. Measured from half its height. */
  const tube = (x: number, up: 1 | -1, t: number): { at: P3; out: P3 } => {
    const end = t < 0 ? -1 : 1;
    const r = (end < 0 ? bottom : top).rise(Math.abs(t));
    const flat = side - (Math.PI / 2) * r.height;
    const around = Math.abs(x) > flat && r.height > 1e-9 ? (Math.abs(x) - flat) / r.height : 0;
    const across = around ? Math.sign(x) * (flat + r.height * Math.sin(around)) : x;
    return {
      at: [across, up * r.height * Math.cos(around), end * r.z],
      out: [Math.sign(x) * Math.sin(around), up * Math.cos(around) * r.dir[0], -end * Math.cos(around) * r.dir[1]],
    };
  };

  return ({ column, end }, [s, t]) => {
    const layer = LAYER[column];
    if (column !== 'front' && sides[column] < 1) {
      const m = column === 'left' ? -1 : 1;
      const angle = sides[column] * Math.PI;
      const d = Math.abs(s) - side;
      return [m * (side + d * Math.cos(angle)), d * Math.sin(angle) + layer * gap * sides[column], t];
    }
    const x = column === 'front' ? s : column === 'left' ? -o.width - s : o.width - s;
    const fold = end === 0 ? 0 : (end < 0 ? bottom : top).fold;
    if (fold === 0) {
      const { at, out } = tube(x, column === 'front' ? -1 : 1, t);
      return [at[0] + out[0] * layer * gap, height + at[1] + out[1] * layer * gap, at[2] + out[2] * layer * gap];
    }
    // Turns around the fold until it lies on the pouch, whatever its form there.
    const d = Math.abs(t) - half;
    const lies = tube(x, 1, end * (half - d));
    const hinge = tube(x, 1, end * half).at[2];
    const back = (lies.at[2] - hinge) * end;
    const up = Math.max(0, lies.at[1]);
    const angle = fold * (d > 1e-9 ? Math.atan2(up, back) : Math.PI);
    const far = mix(d, Math.hypot(up, back), fold);
    const lift = (layer - TOP_LAYER * fold) * gap;
    const out: P3 = [-lies.out[0] * fold, mix(Math.cos(angle), -lies.out[1], fold), mix(-end * Math.sin(angle), -lies.out[2], fold)];
    return [mix(x, lies.at[0], fold) + out[0] * lift, height + far * Math.sin(angle) + out[1] * lift, hinge + end * far * Math.cos(angle) + out[2] * lift];
  };
}

/** The middle of the item: it waits in front of the opening, then slides in. */
export function pouchPose(o: PouchSheet, progress: number): Pose {
  const [length, , thickness] = o.item;
  const inside = done(progress, POUCH_STEP.bottom + 0.25, POUCH_STEP.fill);
  return { x: 0, y: mix(thickness / 2, halfHeight(o), Math.min(1, inside * 4)), z: (1 - inside) * (o.along / 2 + length / 2 + 0.03 * o.along), turn: 0 };
}

/** The surface of something soft that fills a box of this size: like a cushion. `towards` is any way out from its middle. */
export function softForm(towards: P3, size: P3): P3 {
  const [x, y, z] = towards.map(Math.abs);
  const reach = ((x ** 4 + z ** 4) ** (2.5 / 4) + y ** 2.5) ** (1 / 2.5);
  return towards.map((v, i) => ((v / reach) * size[i]) / 2) as P3;
}

/** The outline of the item seen from above, for the cutting plan. */
export function itemOutline(o: PouchSheet): P2[] {
  const [length, width, thickness] = o.item;
  return Array.from({ length: 144 }, (_, i): P2 => {
    const a = (i / 72) * Math.PI;
    const [x, , z] = softForm([Math.cos(a), 0, Math.sin(a)], [width, thickness, length]);
    return [x, z];
  });
}
