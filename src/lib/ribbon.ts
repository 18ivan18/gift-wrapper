// A ribbon around the finished gift: which styles suit it, how long a piece it takes, and where that ribbon is while it is tied.
// It is pulled tight around the paper, so its path is the convex outline of the finished gift and never cuts into it.
// World coordinates are those of fold.ts. All in cm.
import { bottleForm, neckProfile, tieRing } from './bottle';
import { clip, type P2, type P3 } from './fold';
import type { Sheet } from './sheet';

/** `cross` runs once around each way, `band` once around the middle, `neck` around the neck of a bottle. All end in a bow. */
export type RibbonStyle = 'cross' | 'band' | 'neck';
export const RIBBON_NAMES: Record<RibbonStyle, string> = { cross: 'Cross', band: 'Band', neck: 'Neck bow' };

/** The first one is what a ribbon starts with. Something round mostly gets a band, as a cross hides its ends. */
export function ribbonStyles(shape: string): readonly RibbonStyle[] {
  if (shape === 'bottle') return ['neck'];
  return shape === 'cylinder' ? ['band', 'cross'] : ['cross', 'band'];
}

export const RIBBON_COLORS = [
  { id: 'gold', name: 'Gold', color: '#efbd4c' },
  { id: 'red', name: 'Red', color: '#c4322c' },
  { id: 'cream', name: 'Cream', color: '#fff6e4' },
  { id: 'navy', name: 'Navy', color: '#3b5b93' },
] as const;
export type RibbonColor = (typeof RIBBON_COLORS)[number]['id'];

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const ease = (x: number) => x * x * (3 - 2 * x);
/** How far something that lasts from progress `from` to `to` has got, 0 to 1. */
const done = (progress: number, from: number, to: number) => ease(clamp((progress - from) / (to - from), 0, 1));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** The side of the gift the bow sits on, as if it were flat, and the thinnest thing the ribbon goes over. */
function faceOf(o: Sheet): { sides: P2; thinnest: number } {
  switch (o.shape) {
    case 'cylinder': return { sides: [o.diameter, o.length], thinnest: Math.min(o.diameter, o.length) };
    case 'bottle': return { sides: [o.diameter, o.length], thinnest: Math.min(o.diameter, bottleForm(o.diameter, o.length).neck) };
    case 'pouch': return { sides: [o.width, o.length], thinnest: o.item[2] };
    default: return { sides: [o.width, o.length], thinnest: o.height };
  }
}

/** Widths that ribbon is sold in, more or less. */
const WIDTHS = [0.3, 0.6, 1, 1.5, 2.5, 4, 6];

export interface Bow {
  /** From the tip of one loop to the tip of the other. */
  span: number;
  /** Of each end left hanging, once trimmed. */
  tail: number;
  /** A ribbon width that suits it. */
  width: number;
}

/** A bow a little over half as wide as the side it sits on, but no smaller than fingers can tie and no bigger than ribbon can hold up. */
export function bowFor(o: Sheet): Bow {
  const { sides: [a, b], thinnest } = faceOf(o);
  const span = clamp(0.6 * Math.sqrt(a * b), 5, 30);
  const widest = Math.min(span / 5, thinnest / 2);
  const width = WIDTHS.filter((w) => w <= widest).at(-1) ?? WIDTHS[0];
  // On a bottle the tails hang down from the neck and must end above the table.
  const tail = o.shape === 'bottle' ? Math.min(0.8 * span, 0.85 * tieRing(o).height) : 0.8 * span;
  return { span, tail, width };
}

/** Around the finished gift, without the bow. */
export function ribbonPath(o: Sheet, style: RibbonStyle): number {
  switch (o.shape) {
    case 'bottle': return 2 * Math.PI * tieRing(o).radius;
    case 'cylinder': return Math.PI * o.diameter + (style === 'cross' ? 2 * (o.length + o.diameter) : 0);
    // Filled, the paper of a pouch still goes as far around as when it lay flat.
    case 'pouch': return 2 * o.width + (style === 'cross' ? 2 * o.length : 0);
    default: {
      const [short, long] = [Math.min(o.width, o.length), Math.max(o.width, o.length)];
      return 2 * (short + o.height) + (style === 'cross' ? 2 * (long + o.height) : 0);
    }
  }
}

/**
 * Five times the span of the bow. This is a rule of thumb: the two loops take about 2.4 of it, out and back,
 * the tails 0.8 each, and the last one is for the knots and what is trimmed off. As the bow grows with the gift, so does this.
 */
export const bowAllowance = (o: Sheet): number => 5 * bowFor(o).span;

/** The piece to cut, bow included. Rounded up to 5 cm, as the allowance is no more exact than that. */
export const ribbonLength = (o: Sheet, style: RibbonStyle): number => Math.ceil((ribbonPath(o, style) + bowAllowance(o)) / 5 - 1e-9) * 5;

/** Triangles, three points each, and which of them are the dark edge of the ribbon. */
export interface RibbonMesh {
  points: P3[];
  dark: boolean[];
}

export interface RibbonView {
  /** The last step of the paper: it stays as it is from then on. */
  paperDone: number;
  mesh: (progress: number) => RibbonMesh;
  /** How far the gift is tipped over to show its underside, in radians. */
  tip: (progress: number) => number;
  /** How much room the bow takes. */
  span: number;
}

/** Across the ribbon, in shares of its width. The outer two columns are its dark edges, so no lines are needed. */
const COLUMNS = [-0.5, -0.43, 0, 0.43, 0.5];

/** Rows of points across the ribbon, joined up. */
function join(rows: P3[][], endDark = false): RibbonMesh {
  const mesh: RibbonMesh = { points: [], dark: [] };
  for (let i = 1; i < rows.length; i++)
    for (let c = 1; c < COLUMNS.length; c++) {
      const [a, b, d, e] = [rows[i - 1][c - 1], rows[i - 1][c], rows[i][c], rows[i][c - 1]];
      const dark = c === 1 || c === COLUMNS.length - 1 || (endDark && i === rows.length - 1);
      mesh.points.push(a, b, d, a, d, e);
      mesh.dark.push(dark, dark);
    }
  return mesh;
}

/** The convex outline of some points, counterclockwise. */
export function hull(points: P2[]): P2[] {
  // Rounded, or a corner could get lost among points that are only almost on one line.
  const sorted = points.map((p) => p.map((v) => Math.round(v * 1e6) / 1e6) as P2).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const turnsLeft = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0; // never for a point that is there twice
  const chain = (list: P2[]) => {
    const out: P2[] = [];
    for (const p of list) {
      while (out.length > 1 && !turnsLeft(out[out.length - 2], out[out.length - 1], p)) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...chain(sorted), ...chain(sorted.reverse())];
}

const pathLength = (path: P2[]): number => path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);

/** One way around the gift, seen from the side: from the middle of the top down to the middle of the bottom, on both sides. */
export type Strand = [P2[], P2[]];

/** `gap` keeps it off the paper. */
export function strandAround(points: P2[], gap: number): Strand {
  const outline = hull(points);
  const size = (i: 0 | 1) => {
    const all = outline.map((p) => p[i]);
    return { middle: (Math.max(...all) + Math.min(...all)) / 2, half: (Math.max(...all) - Math.min(...all)) / 2 };
  };
  const [across, up] = [size(0), size(1)];
  const loose = outline.map(([p, q]): P2 => [p + ((p - across.middle) / across.half) * gap, q + ((q - up.middle) / up.half) * gap]);
  return ([1, -1] as const).map((side) => {
    const half = clip(loose, (p) => p[0] * side);
    const onMiddle = half.map((_, i) => i).filter((i) => Math.abs(half[i][0]) < 1e-9);
    const top = onMiddle.reduce((a, b) => (half[b][1] > half[a][1] ? b : a));
    const path = [...half.slice(top), ...half.slice(0, top)];
    // Counterclockwise from the top is down the left side.
    return side < 0 ? path : [path[0], ...path.slice(1).reverse()];
  }) as Strand;
}

/** How high the gift is at some distance from its middle; nothing past its edge. */
function heightAt([right, left]: Strand, p: number): number {
  const path = p < 0 ? left : right;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [Math.abs(path[i - 1][0]), Math.abs(path[i][0])];
    if (b <= a) break;
    if (Math.abs(p) <= b) return mix(path[i - 1][1], path[i][1], (Math.abs(p) - a) / (b - a));
  }
  return -Infinity;
}

/** Where a bow sits: `at` takes how far along its loops, along its tails, and out from the gift. */
interface Seat {
  at: (a: number, v: number, n: number) => P3;
  /** How far out the gift is there. */
  surface: (a: number, v: number) => number;
  /** The steepest a tail falls towards the gift, as an angle: over an edge, or not at all when it hangs down beside it. */
  steepest: number;
  /** How far the loops are turned away from the tails, and the tails from each other. */
  lean: number;
  splay: number;
  gap: number;
}

/** The middle line of a tail, as [along, out]: it leaves the knot, drops onto the gift and follows it. */
function tailPath(seat: Seat, bow: Bow, direction: P2, lift: number, length: number): P2[] {
  const step = bow.span / 80;
  const path: P2[] = [[0, bow.width * 0.3]];
  let angle = 0.5;
  for (let s = 0; s < length; ) {
    const [v, n] = path[path.length - 1];
    angle = Math.max(seat.steepest, angle - step / (bow.width * 1.6));
    const next = v + step * Math.cos(angle);
    const floor = seat.surface(direction[0] * next, direction[1] * next) + lift;
    const out = Math.max(n + step * Math.sin(angle), floor);
    if (out === floor) angle = Math.max(angle, Math.atan2(out - n, next - v));
    path.push([next, out]);
    s += Math.hypot(next - v, out - n);
  }
  return path;
}

/** The point at some length along a path, or its end. */
function along(path: P2[], length: number): P2 {
  let left = length;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= d) return [mix(a[0], b[0], left / d), mix(a[1], b[1], left / d)];
    left -= d;
  }
  return path[path.length - 1];
}

/** The middle line of a loop of the bow, as [along, out], `k` from 0 to 1. */
function loopAt(bow: Bow, k: number): P2 {
  const reach = (bow.span / 2) * 1.36;
  const [b1, b2] = [3 * (1 - k) ** 2 * k, 3 * (1 - k) * k ** 2];
  return [reach * (b1 + b2 * 0.94), bow.width * mix(0.24, 0.42, k) + bow.span * (b1 * 0.02 + b2 * 0.42)];
}
const LOOP_ROWS = 28;
/** The ribbon in the two loops and the two tails, as drawn. */
export function bowRibbon(bow: Bow): number {
  return 2 * pathLength(Array.from({ length: LOOP_ROWS + 1 }, (_, i) => loopAt(bow, i / LOOP_ROWS))) + 2 * bow.tail;
}

/**
 * The bow is a stylised one: two teardrop loops, a knot and two tails with a notch. A real one twists in its own way,
 * but takes up about the same ribbon. `knot`, `tails`, `loops` and `trim` tell how far each of them has got.
 */
function drawBow(seat: Seat, bow: Bow, { knot, tails, loops, trim }: { knot: number; tails: number; loops: number; trim: number }): RibbonMesh[] {
  const { width: w } = bow;
  const out: RibbonMesh[] = [];
  if (tails > 0)
    for (const side of [1, -1]) {
      const direction: P2 = [Math.sin(side * seat.splay), Math.cos(side * seat.splay)];
      const lift = seat.gap * (side > 0 ? 2.5 : 4); // they lie on each other beside the knot
      const length = bow.tail * tails * mix(1.35, 1, trim);
      const path = tailPath(seat, bow, direction, lift, length);
      const ROWS = 24;
      const rows = Array.from({ length: ROWS + 2 }, (_, i) => COLUMNS.map((c) => {
        const end = length - trim * w * 0.45 * (1 - 2 * Math.abs(c));
        const s = i > ROWS ? end : Math.max(0, end - 0.07 * w) * (i / ROWS);
        const [d, n] = along(path, s);
        const off = c * w * mix(0.5, 1, ease(clamp(s / (1.5 * w), 0, 1)));
        const [a, v] = [direction[0] * d + direction[1] * off, direction[1] * d - direction[0] * off];
        return seat.at(a, v, Math.max(n, seat.surface(a, v) + lift));
      }));
      out.push(join(rows, true));
    }
  if (loops > 0)
    for (const side of [1, -1]) {
      const [cos, sin] = [Math.cos(seat.lean), Math.sin(seat.lean)];
      const rows = Array.from({ length: LOOP_ROWS + 1 }, (_, i) => {
        const [d, n] = loopAt(bow, i / LOOP_ROWS);
        const off = w * mix(0.4, 1.08, ease(clamp(d / (bow.span * 0.3), 0, 1))); // gathered in the knot
        return COLUMNS.map((c) => {
          const [a, v] = [side * (d * loops * cos + c * off * sin), -d * loops * sin + c * off];
          return seat.at(a, v, Math.max(mix(w * 0.3, n, loops), seat.surface(a, v) + seat.gap * 5));
        });
      });
      out.push(join(rows));
    }
  if (knot > 0)
    out.push(join(Array.from({ length: 25 }, (_, i) => {
      const angle = (i / 24) * 2 * Math.PI;
      return COLUMNS.map((c) => {
        const r = w * knot * (0.4 - 0.5 * c * c); // rounded, like something pulled tight
        return seat.at(c * w * 0.62 * knot, Math.cos(angle) * r * 1.1, w * 0.34 + Math.sin(angle) * r);
      });
    })));
  return out;
}

const merge = (all: RibbonMesh[]): RibbonMesh => ({ points: all.flatMap((m) => m.points), dark: all.flatMap((m) => m.dark) });

/** The part of a strand between two shares of its length, with all its corners. The two sides of the ribbon are `width` apart. */
function lay(path: P2[], from: number, to: number, at: (p: P2, across: number) => P3, width: number): RibbonMesh {
  if (to - from < 1e-6) return { points: [], dark: [] };
  const all = pathLength(path);
  let s = 0;
  const inner = path.filter((p, i) => {
    if (i > 0) s += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]);
    return s > from * all + 1e-9 && s < to * all - 1e-9;
  });
  return join([along(path, from * all), ...inner, along(path, to * all)].map((p) => COLUMNS.map((c) => at(p, c * width))));
}

/** Where flat pieces of paper pass under a ribbon of some width that runs around the middle, across x (0) or along z (2). */
function under(paper: P3[][], axis: 0 | 2, width: number): P2[] {
  const other = axis === 0 ? 2 : 0;
  return [-width / 2, 0, width / 2].flatMap((cut) => paper.flatMap((corners) => corners.flatMap((a, i): P2[] => {
    const b = corners[(i + 1) % corners.length];
    const [da, db] = [a[other] - cut, b[other] - cut];
    if (da * db > 0) return [];
    const k = da === db ? 0 : da / (da - db);
    return [[mix(a[axis], b[axis], k), mix(a[1], b[1], k)]];
  })));
}

/** The ways around the gift, in the order they are laid: seen along z for one across x, and the other way round. */
export function strands(o: Sheet, style: RibbonStyle, paper: P3[][]): { axis: 0 | 2; strand: Strand }[] {
  const gap = gapFor(paper);
  // Around something round first; around a box the shorter way.
  const first = 'width' in o && o.length < o.width ? 2 : 0;
  const axes = style === 'cross' ? [first, first === 0 ? 2 : 0] as const : [first] as const;
  return axes.map((axis, i) => ({ axis, strand: strandAround(under(paper, axis, bowFor(o).width), gap * (1 + i)) }));
}
export const strandLength = (strand: Strand): number => pathLength(strand[0]) + pathLength(strand[1]);

/** Enough to tell the ribbon from the paper under it. */
function gapFor(paper: P3[][]): number {
  const [most, least] = [[-Infinity, -Infinity, -Infinity], [Infinity, Infinity, Infinity]];
  for (const p of paper.flat()) p.forEach((v, i) => { most[i] = Math.max(most[i], v); least[i] = Math.min(least[i], v); });
  return 0.0015 * Math.max(...most.map((v, i) => v - least[i]));
}

/** `paper` is where the pieces of the finished paper are, `paperDone` its last step. */
function wrappedRibbon(o: Sheet, style: RibbonStyle, paper: P3[][], paperDone: number): RibbonView {
  const bow = bowFor(o);
  const gap = gapFor(paper);
  const laid = strands(o, style, paper);
  const [x, z] = ([0, 2] as const).map((axis) => strandAround(under(paper, axis, bow.width), gap * laid.length));
  const top = Math.max(x[0][0][1], z[0][0][1]);
  const reach = (s: Strand) => Math.max(...s.flat().map((p) => Math.abs(p[0])));
  // The tails lie along the longer way across the top, and close enough together to stay on it.
  const lengthwise = reach(z) >= reach(x);
  const room = Math.min(reach(x), reach(z)) * (o.shape === 'cylinder' ? 0.5 : 0.85) - bow.width / 2;
  const seat: Seat = {
    at: (a, v, n) => (lengthwise ? [a, top + n, v] : [v, top + n, -a]),
    surface: (a, v) => (lengthwise ? Math.min(heightAt(x, a), heightAt(z, v)) : Math.min(heightAt(x, v), heightAt(z, -a))) - top,
    steepest: -1.4,
    lean: 0.2,
    splay: clamp(Math.asin(clamp(room / bow.tail, 0, 1)), 0.12, 0.5),
    gap,
  };
  const place = (axis: 0 | 2) => ([p, y]: P2, across: number): P3 => (axis === 0 ? [p, y, across] : [across, y, p]);
  const knotted = paperDone + laid.length;
  /** Where a strand turns in under the gift, as a share of the way down. */
  const turnsIn = (path: P2[]) => 1 - Math.hypot(path[path.length - 1][0] - path[path.length - 2][0], path[path.length - 1][1] - path[path.length - 2][1]) / pathLength(path);

  return {
    paperDone,
    span: bow.span,
    // A cross is turned underneath, so the gift is tipped up for that.
    tip: (progress) => (style === 'cross' ? 1.95 * (done(progress, paperDone + 1, paperDone + 1.25) - done(progress, paperDone + 1.6, paperDone + 1.95)) : 0),
    mesh(progress) {
      const [over, back] = laid;
      const parts: RibbonMesh[] = [];
      if (back) {
        // The first strand goes down from the top. Underneath the ends cross with a quarter turn, drawn as two strands lying on each other, and come up the other way.
        for (const path of over.strand) {
          const edge = turnsIn(path);
          const to = done(progress, paperDone, paperDone + 1) * edge + done(progress, paperDone + 1.2, paperDone + 1.4) * (1 - edge);
          parts.push(lay(path, 0, to, place(over.axis), bow.width));
        }
        for (const path of back.strand) parts.push(lay(path, 1 - done(progress, paperDone + 1.4, paperDone + 2), 1, place(back.axis), bow.width));
      } else {
        for (const path of over.strand) parts.push(lay(path, 1 - done(progress, paperDone, paperDone + 1), 1, place(over.axis), bow.width));
      }
      return merge([...parts, ...drawBow(seat, bow, tied(progress, knotted))]);
    },
  };
}

/** The knot takes a step from `from` on, or part of one, and the bow the next. */
const tied = (progress: number, from: number, to = from + 1) => ({
  knot: done(progress, from, mix(from, to, 0.5)),
  tails: done(progress, mix(from, to, 0.2), to),
  loops: done(progress, to, to + 0.6),
  trim: done(progress, to + 0.65, to + 1),
});

/** Tied around the neck of a standing bottle, with the bow at the front of the view. `bottom` is how high the base of the paper is. */
function neckRibbon(o: Extract<Sheet, { shape: 'bottle' }>, bottom: number, paperDone: number): RibbonView {
  const bow = bowFor(o);
  const gap = 0.0015 * o.length;
  const { height, radius } = tieRing(o);
  const profile = neckProfile(o);
  /** The outer folds of the paper at some height, but never less than under the ribbon. */
  const paperAt = (h: number) => {
    const i = clamp(profile.findIndex((p) => p[0] >= h), 1, profile.length - 1);
    const [a, b] = [profile[i - 1], profile[i]];
    return Math.max(radius, mix(a[1], b[1], clamp((h - a[0]) / (b[0] - a[0]), 0, 1)));
  };
  const FRONT = Math.atan2(120, 170); // the way to HOME in Scene.tsx, from +z
  const around = (angle: number, h: number, r: number): P3 => [r * Math.sin(FRONT + angle), bottom + h, r * Math.cos(FRONT + angle)];
  const seat: Seat = {
    at: (a, v, n) => {
      const [sin, cos] = [Math.sin(FRONT), Math.cos(FRONT)];
      const r = radius + n;
      return [r * sin + a * cos, bottom + height - v, r * cos - a * sin];
    },
    surface: (a, v) => Math.sqrt(Math.max(0, paperAt(height - v) ** 2 - a ** 2)) - radius,
    steepest: 0,
    lean: -0.08,
    splay: 0.2,
    gap,
  };
  const start = paperDone - 1;
  return {
    paperDone,
    span: bow.span,
    tip: () => 0,
    mesh(progress) {
      const reach = done(progress, start, start + 0.6) * Math.PI;
      const ROWS = 32;
      const ring = reach === 0 ? [] : [1, -1].map((side) =>
        // From the back to the front, on both sides.
        join(Array.from({ length: ROWS + 1 }, (_, i) => COLUMNS.map((c) => {
          const h = height + c * bow.width;
          return around(side * (Math.PI - (reach * i) / ROWS), h, paperAt(h) + gap);
        }))));
      return merge([...ring, ...drawBow(seat, bow, tied(progress, start + 0.55, paperDone))]);
    },
  };
}

export function ribbonView(o: Sheet, style: RibbonStyle, paper: P3[][], paperDone: number, bottom: number): RibbonView {
  return o.shape === 'bottle' ? neckRibbon(o, bottom, paperDone) : wrappedRibbon(o, style, paper, paperDone);
}
