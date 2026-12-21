// Folding a sheet around a box that lies turned on it: its four corners come up and over, one after another.
// Sheet and world coordinates are those of fold.ts. `Plan` coordinates are the sheet's turned to run along the box:
// x across it and z along it, both from its middle, so they are also the world's while the paper lies flat.
import { areaOf, clip, layerGap as boxLayerGap, turn, type P2, type P3 } from './fold';
import type { DiagonalSheet } from './sheet';

/** `progress` counts steps, as in fold.ts. */
export const DIAGONAL_STEP = { cut: 0, place: 1, first: 2, second: 3, third: 4, last: 5 } as const;
export const LAST_DIAGONAL_STEP = DIAGONAL_STEP.last;

/** A side of the box, and the corner of the paper that folds over it. The two large corners come first and last. */
interface Flap {
  axis: 'x' | 'z';
  sign: 1 | -1;
  /** 0 to 3, the order they are folded in. */
  order: number;
}
const FLAPS: Flap[] = [
  { axis: 'x', sign: 1, order: 0 },
  { axis: 'z', sign: 1, order: 1 },
  { axis: 'z', sign: -1, order: 2 },
  { axis: 'x', sign: -1, order: 3 },
];

/**
 * The paper off a corner of the box belongs to none of its sides and gets tucked in. With `u` and `v` its distances
 * from the box on the side folded earlier and on the one folded later, its parts are:
 * - `near` (v < u) turns around the box's edge onto the later side, `far` (v > u) is folded back over it;
 * - `overTop` is what of `near` goes on over the top, and `margin` its tip, folded back along the edge of the top;
 * - `overFar` is the piece of `far` that first goes over the top with the earlier side, on low boxes.
 */
type Tuck = 'near' | 'far' | 'overFar' | 'overTop' | 'margin';

export interface DiagonalPiece {
  /** Corners in sheet coordinates, all pieces wound the same way. */
  corners: P2[];
  /** Neither a side nor a tuck: the paper under the box. */
  flap?: Flap;
  tuck?: { earlier: Flap; later: Flap; part: Tuck };
  /** Whether it ends up on top of the box. */
  top: boolean;
}

/** From plan to sheet coordinates, and back. */
export function toSheet(o: DiagonalSheet, [x, z]: P2): P2 {
  const [cos, sin] = [Math.cos(o.turn), Math.sin(o.turn)];
  return [x * cos - z * sin, x * sin + z * cos];
}
function toPlan(o: DiagonalSheet, [s, t]: P2): P2 {
  const [cos, sin] = [Math.cos(o.turn), Math.sin(o.turn)];
  return [s * cos + t * sin, t * cos - s * sin];
}

/** How far a point of the plan lies past a side of the box; not past it when negative. */
const past = (o: DiagonalSheet, { axis, sign }: Flap, [x, z]: P2) => (axis === 'x' ? sign * x - o.width / 2 : sign * z - o.length / 2);

export function diagonalPieces(o: DiagonalSheet): DiagonalPiece[] {
  const [s, t, h] = [o.around / 2, o.along / 2, o.height];
  const sheet = ([[-s, -t], [s, -t], [s, t], [-s, t]] as P2[]).map((p) => toPlan(o, p));
  const out: DiagonalPiece[] = [];
  /** Keeps the part of the sheet where none of the limits is negative. */
  const add = (piece: Omit<DiagonalPiece, 'corners'>, ...limits: ((p: P2) => number)[]) => {
    const corners = limits.reduce(clip, sheet);
    if (corners.length > 2 && areaOf(corners) > 1e-9) out.push({ ...piece, corners: corners.map((p) => toSheet(o, p)) });
  };
  const off = (flap: Flap) => (p: P2) => past(o, flap, p);
  const within = (flap: Flap) => (p: P2) => -past(o, flap, p);

  add({ top: false }, ...FLAPS.map(within));
  for (const flap of FLAPS) {
    const u = off(flap);
    const beside = FLAPS.filter((f) => f.axis !== flap.axis).map(within);
    add({ flap, top: false }, u, (p) => h - u(p), ...beside);
    add({ flap, top: true }, (p) => u(p) - h, ...beside);
  }
  for (const earlier of FLAPS)
    for (const later of FLAPS) {
      if (earlier.axis === later.axis || earlier.order > later.order) continue;
      const [u, v] = [off(earlier), off(later)];
      const tuck = (part: Tuck, top: boolean, ...limits: ((p: P2) => number)[]) => add({ tuck: { earlier, later, part }, top }, u, v, ...limits);
      const [near, far] = [(p: P2) => u(p) - v(p), (p: P2) => v(p) - u(p)];
      tuck('near', false, near, (p) => h - u(p));
      tuck('far', false, far, (p) => h - v(p));
      tuck('far', true, far, (p) => v(p) - h, (p) => h - u(p));
      tuck('overFar', true, far, (p) => u(p) - h);
      tuck('overTop', true, near, (p) => u(p) - h, (p) => v(p) - (u(p) - h));
      tuck('margin', true, (p) => u(p) - h - v(p));
    }
  return out;
}

/** Space between layers of paper: there are more of them than on a tube, so they lie closer. */
export const layerGap = (o: DiagonalSheet): number => boxLayerGap(o) * 0.8;

/** How far each layer of a tuck lies inside the corner of paper that covers it, in layers. */
const DEPTH: Record<Tuck, number> = { margin: 1.05, overTop: 0.7, near: 0.7, overFar: 0.35, far: 0.35 };

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** `gap` 0 gives the exact folds. Otherwise the paper goes around a box bigger by a hair, and higher for each next corner. */
export function diagonalPlace(o: DiagonalSheet, piece: DiagonalPiece, at: P2, progress: number, gap = layerGap(o)): P3 {
  const plan = toPlan(o, at);
  const h = o.height;
  const swell = 1.5 * gap;
  /** First the side goes up, then the rest over the top: together, the paper would cut through the box. */
  const angles = ({ order }: Flap) => {
    const start = DIAGONAL_STEP.place + order;
    return { side: turn(progress, start, start + 0.5), lid: turn(progress, start + 0.5, start + 1) };
  };
  const raised = (flap: Flap) => mix(h, h + gap * (1 + 1.5 * flap.order), angles(flap).side / (Math.PI / 2));
  /** Distances from the box, stretched by a hair to reach the height of the layer. */
  const reach = (d: number, height: number) => (d <= h ? (d * height) / h : d - h + height);
  /** Paper pulled up along a side and then over the top: how far outside the box and how high. */
  const over = (flap: Flap, d: number): P2 => {
    const { side, lid } = angles(flap);
    const height = raised(flap);
    const wall = Math.min(d, height);
    const rest = d - wall;
    return [wall * Math.cos(side) + rest * Math.cos(side + lid), wall * Math.sin(side) + rest * Math.sin(side + lid)];
  };
  const world = (a: Flap, outA: number, b: number, y: number): P3 => {
    const w = a.sign * ((a.axis === 'x' ? o.width : o.length) / 2 + swell + outA);
    return a.axis === 'x' ? [w, y, b] : [b, y, w];
  };
  /** Inside the edges of the box, the paper is wider by a hair too. */
  const beside = (axis: 'x' | 'z') => (axis === 'x' ? plan[0] * (1 + (2 * swell) / o.width) : plan[1] * (1 + (2 * swell) / o.length));

  if (piece.flap) {
    const { flap } = piece;
    const [out, y] = over(flap, reach(past(o, flap, plan), raised(flap)));
    return world(flap, out, beside(flap.axis === 'x' ? 'z' : 'x'), y);
  }
  if (!piece.tuck) return [beside('x'), 0, beside('z')];

  const { earlier, later, part } = piece.tuck;
  /** From the corner of the box: outwards from the earlier side, outwards from the later one, and up. */
  const fromCorner = (a: number, b: number, y: number) =>
    world(earlier, a, later.sign * ((later.axis === 'x' ? o.width : o.length) / 2 + swell + b), y);
  const { side, lid } = angles(later);
  const height = mix(raised(earlier), raised(later), side / (Math.PI / 2));
  const u = reach(past(o, earlier, plan), height);
  const v = reach(past(o, later, plan), height);
  // Until the later side moves, this paper sticks straight out from the earlier one.
  if (side === 0) {
    const [a, y] = over(earlier, u);
    return fromCorner(a, v, y);
  }

  // The later side goes up and the tuck swings in between it and the box. The creases are hinges between stiff pieces:
  // `near` turns around the edge of the box, just as far as `far` between it and the later side needs to stay flat.
  const swing = Math.PI / 2 - side < 1e-9 ? 0 : (1 - Math.sin(side)) / Math.cos(side);
  const inwards = -Math.sqrt(1 - swing * swing);
  // Over the top, `margin` turns up around the edge of the top, again just as far as `overTop` needs to stay flat.
  const cosUp = swing < 1e-9 ? 0 : (1 + inwards) / swing;
  const sinUp = Math.sqrt(1 - cosUp * cosUp);
  const [cos, sin] = [Math.cos(side), Math.sin(side)];
  const k = u - height;
  let p: P3;
  if (part === 'near') p = [v * inwards, v * swing, u];
  else if (part === 'far') p = [u * inwards, u * swing + (v - u) * cos, u + (v - u) * sin];
  else if (part === 'margin') p = [-k, v * cosUp, height + v * sinUp];
  else if (part === 'overTop') p = [-k + (v - k) * inwards, k * cosUp + (v - k) * swing, height + k * sinUp];
  // Only this one stretches a little on the way.
  else p = [height * inwards - k, height * swing + k * cosUp + (v - u) * cos, height + k * sinUp + (v - u) * sin];

  // Then all that is above the edge folds over the top with the later side.
  let [a, b, y] = p;
  const layer = DEPTH[part] * gap;
  b -= layer * sin;
  if (piece.top) {
    const above = y - height;
    b -= above * Math.sin(lid);
    y = height + above * Math.cos(lid) - layer * Math.sin(lid);
  }
  return fromCorner(a, b, y);
}

/** The part of the line from `a` to `b` inside a convex polygon, as shares of its length. Null when there is none. */
function inside(a: P2, b: P2, polygon: P2[]): [number, number] | null {
  const facing = Math.sign(areaOf(polygon));
  let [from, to] = [0, 1];
  for (let i = 0; i < polygon.length; i++) {
    const [p, q] = [polygon[i], polygon[(i + 1) % polygon.length]];
    const depth = (c: P2) => (facing * ((q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0]))) / Math.hypot(q[0] - p[0], q[1] - p[1]) + 1e-6;
    const [da, db] = [depth(a), depth(b)];
    if (da < 0 && db < 0) return null;
    if (da < 0) from = Math.max(from, da / (da - db));
    if (db < 0) to = Math.min(to, da / (da - db));
  }
  return to - from > 1e-6 ? [from, to] : null;
}

/** The edges of the pieces, cut where other paper comes to lie over them, and the moment it does. */
export function diagonalLines(o: DiagonalSheet): { piece: DiagonalPiece; line: [P2, P2]; until: number }[] {
  const pieces = diagonalPieces(o);
  const onTop = (piece: DiagonalPiece, p: P2): P2 => {
    const [x, , z] = diagonalPlace(o, piece, p, LAST_DIAGONAL_STEP, 0);
    return [x, z];
  };
  const lids = pieces.filter((p) => p.flap && p.top).map((p) => ({ order: p.flap!.order, corners: p.corners.map((c) => onTop(p, c)) }));
  const done = (order: number) => DIAGONAL_STEP.first + order;
  return pieces.flatMap((piece) =>
    piece.corners.flatMap((a, i) => {
      const b = piece.corners[(i + 1) % piece.corners.length];
      // A tuck disappears behind the side folded over it, or under its lid.
      if (piece.tuck) return [{ piece, line: [a, b] as [P2, P2], until: done(piece.tuck.later.order) - (piece.top ? 0 : 0.5) }];
      const { flap } = piece;
      if (!flap || !piece.top) return [{ piece, line: [a, b] as [P2, P2], until: Infinity }];
      let open = [{ from: 0, to: 1, until: Infinity }];
      for (const lid of lids.filter((l) => l.order > flap.order).sort((p, q) => p.order - q.order)) {
        const under = inside(onTop(piece, a), onTop(piece, b), lid.corners);
        if (!under) continue;
        open = open.flatMap((s) => {
          const [from, to] = [Math.max(s.from, under[0]), Math.min(s.to, under[1])];
          if (s.until < Infinity || from >= to) return [s];
          return [{ ...s, to: from }, { from, to, until: done(lid.order) }, { ...s, from: to }].filter((part) => part.to - part.from > 1e-6);
        });
      }
      const at = (k: number): P2 => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
      return open.map(({ from, to, until }) => ({ piece, line: [at(from), at(to)] as [P2, P2], until }));
    }));
}
