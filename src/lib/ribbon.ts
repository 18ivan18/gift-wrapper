// A ribbon around the finished gift: which styles suit it, how long a piece it takes, and where that ribbon is while it is tied.
// It is pulled tight around the paper, so its path is the convex outline of the finished gift and never cuts into it.
// World coordinates are those of fold.ts. All in cm.
import { bottleForm, neckProfile, tieRing } from './bottle';
import { clip, type P2, type P3 } from './fold';
import type { Sheet } from './sheet';
import { add, cross, done, mix, TIE, TIED, toSeat, toWorld, tying, unit, type Bow, type Dot, type Seat } from './tie';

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
 * Four times the span of the bow and 14 times the width of the ribbon: the two loops take 2.4 spans, out and back, the tails 0.8 each,
 * and the rest is for the knots, which take more of a wide ribbon. The longer end of the drawn bow decides, as the ribbon starts from its middle.
 */
export const bowAllowance = (o: Sheet): number => 4 * bowFor(o).span + 14 * bowFor(o).width;

/** The piece to cut, bow included. Rounded up to 5 cm, as the allowance is no more exact than that. */
export const ribbonLength = (o: Sheet, style: RibbonStyle): number => Math.ceil((ribbonPath(o, style) + bowAllowance(o)) / 5 - 1e-9) * 5;

/** Triangles, three points each, and what each is part of: one half of the ribbon (0), the other half (1), or a dark edge (2). */
export interface RibbonMesh {
  points: P3[];
  kinds: number[];
}

export interface RibbonView {
  /** How far the paper is: it waits while the ribbon is tied. */
  paper: (progress: number) => number;
  mesh: (progress: number) => RibbonMesh;
  /** How far the gift is tipped over to show its underside, in radians. */
  tip: (progress: number) => number;
  /** How much the two halves differ in colour, to tell them apart while they are tied. */
  shade: (progress: number) => number;
  /** From the whole gift (0) to the knot, seen from close by (1). */
  close: (progress: number) => number;
  /** How much more room than the gift the loose ends take, as a share of it. */
  loose: (progress: number) => number;
  /** Where the knot is, its directions to the right, down and out, and how far its top is turned up from facing the viewer. */
  knot: Pick<Seat, 'origin' | 'a' | 'v' | 'n'> & { raised: number };
  /** How long each loose end is, how much of it the finished bow needs, and where their middle lines are while they are tied. */
  ends: { length: number; needed: [number, number]; at: (progress: number) => P3[][] };
  /** How much room the bow takes, and how much there is around it when seen from close by. */
  span: number;
  room: (progress: number) => number;
}

/** Across the ribbon, in shares of its width. The outer two columns are its dark edges, so no lines are needed. */
const COLUMNS = [-0.5, -0.43, 0, 0.43, 0.5];
const EDGE = 2;

/** Rows of points across the ribbon, joined up. */
function join(rows: P3[][], half: number, endDark = false): RibbonMesh {
  const mesh: RibbonMesh = { points: [], kinds: [] };
  for (let i = 1; i < rows.length; i++)
    for (let c = 1; c < COLUMNS.length; c++) {
      const [a, b, d, e] = [rows[i - 1][c - 1], rows[i - 1][c], rows[i][c], rows[i][c - 1]];
      const kind = c === 1 || c === COLUMNS.length - 1 || (endDark && i === rows.length - 1) ? EDGE : half;
      mesh.points.push(a, b, d, a, d, e);
      mesh.kinds.push(kind, kind);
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

const merge = (all: RibbonMesh[]): RibbonMesh => ({ points: all.flatMap((m) => m.points), kinds: all.flatMap((m) => m.kinds) });

/** Where the ribbon leaves the gift: the point, and the directions straight on and away from the gift. */
interface Leave {
  p: P3;
  on: P3;
  out: P3;
}

const STRAIGHTER = 0.1;
/** One half of the ribbon on its way around the gift. */
interface Way {
  /** How long it is, up to where it is knotted. */
  length: number;
  /** Wrapped as far as `share`: the rows that lie on the gift, how long that is, and where the rest leaves it. */
  laid: (share: number) => { rows: Dot[]; length: number; leave: Leave };
}

/** A path in a plane as a way: along each side of it, and around each corner, where only the loose end turns. */
function wayAlong(path: P2[], at: (p: P2) => P3, outward: 1 | -1): Way {
  const length = pathLength(path);
  const angles = path.slice(1).map((p, i) => Math.atan2(p[1] - path[i][1], p[0] - path[i][0]));
  /** The path and the turns in it, each with the share of the time it takes. */
  const stops: { time: number; p: P2; angle: number; done: number }[] = [{ time: 0, p: path[0], angle: angles[0], done: 0 }];
  for (let i = 1; i < path.length; i++) {
    const last = stops[stops.length - 1];
    const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    stops.push({ time: last.time + d, p: path[i], angle: last.angle, done: last.done + d });
    if (i === path.length - 1) break;
    const turn = Math.atan2(Math.sin(angles[i] - angles[i - 1]), Math.cos(angles[i] - angles[i - 1]));
    stops.push({ time: last.time + d + Math.abs(turn) * 0.12 * length, p: path[i], angle: last.angle + turn, done: last.done + d });
  }
  const flat = at([0, 0]);
  const direction = (angle: number): P3 => add(at([Math.cos(angle), Math.sin(angle)]), flat, -1);
  return {
    length,
    laid(share) {
      const time = share * stops[stops.length - 1].time;
      const i = clamp(stops.findIndex((s) => s.time >= time - 1e-9), 1, stops.length - 1);
      const [a, b] = [stops[i - 1], stops[i]];
      const k = b.time > a.time ? clamp((time - a.time) / (b.time - a.time), 0, 1) : 1;
      const angle = mix(a.angle, b.angle, k);
      const p: P2 = [mix(a.p[0], b.p[0], k), mix(a.p[1], b.p[1], k)];
      const leave = { p: at(p), on: direction(angle), out: direction(angle + (outward * Math.PI) / 2) };
      const side = cross(leave.out, leave.on);
      return { rows: [...stops.slice(0, i), { p }].map((s) => ({ p: at(s.p), side, wide: 1 })), length: mix(a.done, b.done, k), leave };
    },
  };
}

/** The loose end from where it leaves the gift: held out straight, then curling up as ribbon off a roll does. It is pulled straighter, by `curl`, to be knotted. */
function looseEnd({ p, on, out }: Leave, span: number, length: number, curl: number): Dot[] {
  const COUNT = 60;
  const straight = 0.7 * span;
  const curled = Math.max(0, length - straight);
  // Its curl gets tighter steadily, with at most two turns.
  const tighter = curl * Math.min(6.4 / span ** 2, (8 * Math.PI) / Math.max(curled, 1e-6) ** 2);
  const side = cross(out, on);
  const step = length / COUNT;
  let [x, y] = [0, 0];
  const dots: Dot[] = [{ p, side, wide: 1 }];
  for (let i = 0; i < COUNT; i++)
    for (let j = 0; j < 4; j++) {
      const s = Math.max(0, step * (i + (j + 0.5) / 4) - straight);
      const angle = (tighter * s * s) / 2;
      x += (Math.cos(angle) * step) / 4;
      y += (Math.sin(angle) * step) / 4;
      if (j === 3) dots.push({ p: add(add(p, on, x), out, y), side, wide: 1 });
    }
  return dots;
}

/** Rows of points along a strip. Its width goes square to the way it runs, and turns evenly. */
function strip(dots: Dot[], width: number, half: number, onGift: (p: P3) => P3 = (p) => p, endDark = false): RibbonMesh {
  const sides: P3[] = [];
  dots.forEach((d, i) => {
    const [a, b] = [dots[Math.max(0, i - 1)].p, dots[Math.min(dots.length - 1, i + 1)].p];
    const on = unit(add(b, a, -1));
    const square = add(d.side, on, -(d.side[0] * on[0] + d.side[1] * on[1] + d.side[2] * on[2]));
    const before = sides[i - 1];
    if (Math.hypot(...square) < 0.15 && before) return void sides.push(before);
    const side = unit(square);
    const same = before ? before[0] * side[0] + before[1] * side[1] + before[2] * side[2] : 1;
    sides.push(same < 0 ? [-side[0], -side[1], -side[2]] : side);
  });
  for (let round = 0; round < 3; round++)
    for (let i = 1; i < sides.length - 1; i++) sides[i] = unit(add(add(sides[i - 1], sides[i], 2), sides[i + 1]));
  return join(dots.map((d, i) => COLUMNS.map((c) => onGift(add(d.p, sides[i], c * width * d.wide)))), half, endDark);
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

/**
 * The ways around the gift, in the order they are laid: seen along z for one across x, and the other way round.
 * The last one goes the shorter way, so that the tails of the bow, which lie across it, have the longer one.
 */
export function strands(o: Sheet, style: RibbonStyle, paper: P3[][]): { axis: 0 | 2; strand: Strand }[] {
  const gap = gapFor(paper);
  const last = lastAxis(o, style);
  const axes = style === 'cross' ? [last === 0 ? 2 : 0, last] as const : [last] as const;
  return axes.map((axis, i) => ({ axis, strand: strandAround(under(paper, axis, bowFor(o).width), gap * (1 + i)) }));
}
function lastAxis(o: Sheet, style: RibbonStyle): 0 | 2 {
  if (o.shape === 'cylinder') return style === 'cross' && o.length < o.diameter ? 2 : 0;
  return 'width' in o && o.length < o.width ? 2 : 0;
}
export const strandLength = (strand: Strand): number => pathLength(strand[0]) + pathLength(strand[1]);

/** Enough to tell the ribbon from the paper under it. */
function gapFor(paper: P3[][]): number {
  const [most, least] = [[-Infinity, -Infinity, -Infinity], [Infinity, Infinity, Infinity]];
  for (const p of paper.flat()) p.forEach((v, i) => { most[i] = Math.max(most[i], v); least[i] = Math.min(least[i], v); });
  return 0.0015 * Math.max(...most.map((v, i) => v - least[i]));
}

/** The two halves of the ribbon in the order of `tying`, laid around the gift by `wrapping` and then tied. */
interface Tied {
  seat: Seat;
  bow: Bow;
  length: number;
  ways: [Way, Way];
  /** Where the halves are while they go around, and what of them lies on the gift for good. */
  wrapping: (progress: number) => { half: number; share: number; way: Way; from?: P3; fixed?: boolean; curl?: number }[];
}

/** From where they leave the gift for the knot, the ends as `tying` wants them. */
function tie({ seat, bow, length, ways }: Tied) {
  const left = length - Math.max(ways[0].length, ways[1].length);
  const starts = ways.map((way) => looseEnd(way.laid(1).leave, bow.span, left, STRAIGHTER).map((d): Dot => ({
    p: toSeat(seat, d.p), side: toSeat(seat, add(seat.origin, d.side)), wide: 1,
  }))) as [Dot[], Dot[]];
  return { left, knot: tying(seat, bow, starts, left) };
}

/** One end while it is tied, and what is cut off it, falling away. `trim` is how far that has got. */
function endMesh(seat: Seat, bow: Bow, strayed: Dot[], half: number, cut: number, trim: number): RibbonMesh[] {
  const lift = seat.gap * (half ? 2.5 : 4); // where both lie on the gift, one lies on the other
  const [far, wide] = [seat.reach[0], seat.reach[1]];
  /** The gift, going on steeply past its edges, so that nothing jumps there. */
  const floor = (a: number, v: number) => {
    const [x, y] = [clamp(a, -far, far), clamp(v, -wide, wide)];
    return seat.surface(x, y) - 4 * Math.hypot(a - x, v - y) + lift;
  };
  const onGift = ([a, v, n]: P3): P3 => toWorld(seat, [a, v, Math.max(n, floor(a, v))]);
  // The whole width stays off the gift, and is lifted to that evenly.
  const least = strayed.map(({ p: [a, v], side }) => Math.max(...[-0.5, 0, 0.5].map((c) => floor(a + side[0] * c * bow.width, v + side[1] * c * bow.width))));
  let raise = strayed.map((d, i) => Math.max(0, least[i] - d.p[2]));
  for (let round = 0; round < 16; round++) raise = raise.map((x, i) => Math.max(x, ((raise[i - 1] ?? x) + (raise[i + 1] ?? x)) / 2));
  const dots = strayed.map((d, i): Dot => ({ ...d, p: [d.p[0], d.p[1], d.p[2] + raise[i]] }));
  const at = [0];
  for (let i = 1; i < dots.length; i++) at.push(at[i - 1] + Math.hypot(...add(dots[i].p, dots[i - 1].p, -1)));
  const all = at[at.length - 1];
  const point = (s: number): Dot => {
    const i = clamp(at.findIndex((x) => x >= s), 1, at.length - 1);
    const k = clamp((s - at[i - 1]) / (at[i] - at[i - 1] || 1), 0, 1);
    return { p: add(dots[i - 1].p, add(dots[i].p, dots[i - 1].p, -1), k), side: dots[i].side, wide: dots[i].wide };
  };
  const w = bow.width;
  const end = trim > 0 ? Math.min(cut, all) : all;
  // The dark line across the end is a last short row.
  const upTo = (to: number) => [...dots.filter((_, i) => at[i] < to - 0.1 * w), point(to - 0.07 * w), point(to)];
  if (trim <= 0) return [strip(upTo(end), w, half, onGift, true)];
  // A notch: the last rows are drawn back in the middle.
  const from = Math.max(0, end - 1.2 * w);
  const kept = [...dots.filter((_, i) => at[i] < from), point(from)];
  const tail = COLUMNS.map((c) => {
    const reach = end - 0.45 * w * (1 - 2 * Math.abs(c));
    return [0, 0.25, 0.5, 0.75, 1].map((k) => mix(from, reach - 0.07 * w, k)).concat(reach);
  });
  const across = (s: number, c: number) => {
    const [d, on] = [point(s), unit(add(point(Math.min(all, end)).p, point(from).p, -1))];
    const side = unit(add(d.side, on, -(d.side[0] * on[0] + d.side[1] * on[1] + d.side[2] * on[2])));
    return onGift(add(d.p, side, c * w));
  };
  const parts = [strip(kept, w, half, onGift), join(tail[0].map((_, i) => COLUMNS.map((c, j) => across(tail[j][i], c))), half, true)];
  if (trim < 1 && all - end > 0.2 * w) {
    const scrap = [point(end), ...dots.filter((_, i) => at[i] > end)];
    const [away, up] = [3 * bow.span * trim ** 2, 0.3 * bow.span * Math.sin(trim * Math.PI)];
    parts.push(strip(scrap.map((d) => ({ ...d, p: add(d.p, [0, away, up]) })), w, half, onGift, true));
  }
  return parts;
}

/** What the scene needs of a ribbon that goes around until `start` and is tied from then on. `size` is that of the gift. */
function viewOf(tied: Tied, size: number, start: number, raised: number, rest: Pick<RibbonView, 'paper' | 'tip'>, first: number, below?: (lift: number) => RibbonMesh[]): RibbonView {
  const { seat, bow, length, ways } = tied;
  const { left, knot } = tie(tied);
  const end = start + TIED;
  const spare = Math.min(0.8, (4 * bow.span) / size);
  return {
    ...rest,
    span: bow.span,
    ends: { length: left, needed: knot.cut, at: (progress) => knot.ends(progress - start).map((dots) => dots.map((d) => d.p)) },
    room: (progress) => bow.span * mix(2.6, 1.95, done(progress, start + TIE.loop, start + TIE.loop + 0.6)),
    knot: { origin: seat.origin, a: seat.a, v: seat.v, n: seat.n, raised },
    shade: (progress) => 1 - done(progress, end - 0.55, end - 0.3),
    close: (progress) => done(progress, start, start + 0.4) - done(progress, end - 0.5, end),
    loose: (progress) => spare * (done(progress, first - 0.5, first) - done(progress, start, start + 0.4)),
    mesh(progress) {
      if (progress <= first) return { points: [], kinds: [] };
      if (progress < start)
        return merge(tied.wrapping(progress).flatMap(({ half, share, way, from = [0, 0, 0], fixed, curl = 1 }) => {
          const { rows, length: laid, leave } = way.laid(share);
          const move = (d: Dot): Dot => ({ ...d, p: add(d.p, from) });
          const lying = strip(rows.map(move), bow.width, half);
          return fixed ? [lying] : [lying, strip(looseEnd(leave, bow.span, length - laid, curl).map(move), bow.width, half, undefined, true)];
        }));
      const time = progress - start;
      const trim = clamp((time - TIE.trim - 0.08) / 0.4, 0, 1);
      return merge([
        ...(below ? below(knot.lift(time)) : ways.map((way, half) => strip(way.laid(1).rows, bow.width, half))),
        ...knot.ends(time).flatMap((dots, half) => endMesh(seat, bow, dots, half, Math.min(left, knot.cut[half]), trim)),
      ]);
    },
  };
}

/** The first part of a path. */
function cutPath(path: P2[], length: number): P2[] {
  let s = 0;
  const kept = path.filter((p, i) => (i > 0 ? (s += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1])) : 0) < length - 1e-9);
  return [...kept, along(path, length)];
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

/** `paper` is where the pieces of the finished paper are, `paperDone` its last step. */
function wrappedRibbon(o: Sheet, style: RibbonStyle, paper: P3[][], paperDone: number): RibbonView {
  const bow = bowFor(o);
  const gap = gapFor(paper);
  const laid = strands(o, style, paper);
  const last = laid[laid.length - 1];
  const [x, z] = ([0, 2] as const).map((axis) => strandAround(under(paper, axis, bow.width), gap * laid.length));
  const top = last.strand[0][0][1];
  const reach = (s: Strand) => Math.max(...s.flat().map((p) => Math.abs(p[0])));
  // The loops lie along the last way around the gift, as that is where its ends come from. The tails lie across it.
  const lengthwise = last.axis === 0;
  const loops = reach(lengthwise ? x : z);
  const seat: Seat = {
    origin: [0, top, 0],
    a: lengthwise ? [1, 0, 0] : [0, 0, -1],
    v: lengthwise ? [0, 0, 1] : [1, 0, 0],
    n: [0, 1, 0],
    surface: (a, v) => (lengthwise ? Math.min(heightAt(x, a), heightAt(z, v)) : Math.min(heightAt(x, v), heightAt(z, -a))) - top,
    reach: (lengthwise ? [reach(x), reach(z)] : [reach(z), reach(x)]).map((far) => far * 0.999) as P2,
    steepest: -1.4,
    lean: 0.2,
    // Close enough together to stay on the gift.
    splay: clamp(Math.asin(clamp((loops * (o.shape === 'cylinder' ? 0.5 : 0.85) - bow.width / 2) / bow.tail, 0, 1)), 0.22, 0.5),
    gap,
    from: Math.min(1.3 * Math.max(bow.width, 0.1 * bow.span), 0.8 * loops),
  };
  const place = (axis: 0 | 2) => ([p, y]: P2): P3 => (axis === 0 ? [p, y, 0] : [0, y, p]);
  const knotted = paperDone + laid.length;
  /** On which side of the last strand the end is that comes from the left of the bow. */
  const left = lengthwise ? -1 : 1;
  const [right, other] = [last.strand[0], last.strand[1]];
  const sides = (left < 0 ? [other, right] : [right, other]).map((path) => {
    const up = [...path].reverse();
    // Up to where it is knotted.
    return { path: cutPath(up, pathLength(up) - seat.from), away: (path === right ? 1 : -1) as 1 | -1 };
  });
  /** Seen with y up, going up on the right side the gift is on the left. */
  const up = sides.map(({ path, away }) => wayAlong(path, place(last.axis), away > 0 ? -1 : 1)) as [Way, Way];
  const size = Math.max(reach(x), reach(z), top) * 2;
  const half = ribbonLength(o, style) / 2;

  if (style === 'band') {
    return viewOf({
      seat, bow, length: half, ways: up,
      // It is laid down first, and the gift on it.
      wrapping: (progress) => up.map((way, i) => ({ half: i, way, share: done(progress, paperDone + 0.25, paperDone + 1), curl: mix(1, STRAIGHTER, done(progress, paperDone + 0.6, paperDone + 1)), from: [0, -2 * size * (1 - done(progress, paperDone, paperDone + 0.25)), 0] })),
    }, size, knotted, 0.85, { paper: (progress) => Math.min(progress, paperDone), tip: () => 0 }, paperDone);
  }

  const over = laid[0];
  // Which half goes down on which side does not matter, as long as both turn the same way underneath.
  const down = over.strand.map((path, i) => wayAlong(path, place(over.axis), i === 0 ? 1 : -1)) as [Way, Way];
  const downLength = down[0].length;
  /** The second way of each half, its length counted from the middle of the ribbon. */
  const ways = up.map((way): Way => ({
    length: downLength + way.length,
    laid(share) {
      const on = way.laid(share);
      return { ...on, length: downLength + on.length };
    },
  })) as [Way, Way];
  /** The corner under the gift, where the loose end turns from one way to the other. */
  const turning = (i: number, share: number): Way => ({
    length: downLength,
    laid() {
      const { rows, leave } = down[i].laid(1);
      const { on } = up[i].laid(0).leave;
      const angle = (share * Math.PI) / 2;
      return { rows, length: downLength, leave: { ...leave, on: add(add([0, 0, 0], leave.on, Math.cos(angle)), on, Math.sin(angle)) } };
    },
  });
  const edge = 0.7; // about where it has gone down the side, before the gift is tipped
  return viewOf({
    seat, bow, length: half, ways,
    wrapping(progress) {
      const p = progress - paperDone;
      const from: P3 = [0, 2 * size * (1 - done(p, 0, 0.3)), 0];
      const [to, turned, back] = [done(p, 0.3, 1) * edge + done(p, 1.15, 1.35) * (1 - edge), done(p, 1.35, 1.55), done(p, 1.55, 2)];
      return [0, 1].flatMap((i): ReturnType<Tied['wrapping']> => {
        if (turned < 1) return [{ half: i, share: to, way: turned > 0 ? turning(i, turned) : down[i], from }];
        return [{ half: i, share: 1, way: down[i], fixed: true }, { half: i, share: back, way: ways[i], curl: mix(1, STRAIGHTER, back) }];
      });
    },
  }, size, knotted, 0.85, {
    paper: (progress) => Math.min(progress, paperDone),
    // It is turned underneath, so the gift is tipped up for that.
    tip: (progress) => 1.95 * (done(progress, paperDone + 1, paperDone + 1.2) - done(progress, paperDone + 1.65, paperDone + 1.95)),
  }, paperDone, (lift) => [0, 1].flatMap((i) => {
    const rows = down[i].laid(1).rows;
    // In the middle of the top it is lifted a little, to let an end under it.
    const [a, b] = [rows[0].p, rows[1].p];
    const far = Math.min(1, (2.5 * Math.max(bow.width, 0.11 * bow.span)) / Math.hypot(...add(b, a, -1)));
    const bump = Array.from({ length: 9 }, (_, j): Dot => ({ ...rows[0], p: add(add(a, add(b, a, -1), (far * j) / 8), [0, 1, 0], lift * (1 - (j / 8) ** 2) ** 2) }));
    return [strip([...bump, ...rows.slice(far < 1 ? 1 : 2)], bow.width, i), strip(up[i].laid(1).rows, bow.width, i)];
  }));
}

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
  const [sin, cos] = [Math.sin(FRONT), Math.cos(FRONT)];
  const seat: Seat = {
    origin: [radius * sin, bottom + height, radius * cos],
    a: [cos, 0, -sin],
    v: [0, -1, 0],
    n: [sin, 0, cos],
    surface: (a, v) => Math.sqrt(Math.max(0, paperAt(height - v) ** 2 - a ** 2)) - radius,
    reach: [Infinity, Infinity],
    steepest: 0,
    lean: -0.08,
    splay: 0.24,
    gap,
    from: Math.min(1.3 * Math.max(bow.width, 0.1 * bow.span), 0.8 * radius),
  };
  const start = paperDone - 1;
  const ring = paperAt(height) + gap;
  const until = Math.PI - Math.asin(seat.from / ring);
  /** From the back to the front, on the left and on the right. */
  const ways = ([-1, 1] as const).map((side): Way => ({
    length: until * ring,
    laid(share) {
      const at = (angle: number) => {
        const [s, c] = [Math.sin(FRONT + side * (Math.PI - angle)), Math.cos(FRONT + side * (Math.PI - angle))];
        return { p: [ring * s, bottom + height, ring * c] as P3, on: [-side * c, 0, side * s] as P3, out: [s, 0, c] as P3 };
      };
      const [ROWS, reach] = [32, share * until];
      return { rows: Array.from({ length: ROWS + 1 }, (_, i) => ({ p: at((reach * i) / ROWS).p, side: [0, 1, 0], wide: 1 })), length: reach * ring, leave: at(reach) };
    },
  })) as [Way, Way];
  return viewOf({
    seat, bow, length: ribbonLength(o, 'neck') / 2, ways,
    wrapping: (progress) => {
      const away = -2.5 * o.length * (1 - done(progress, start, start + 0.3));
      return ways.map((way, half) => ({ half, way, share: done(progress, start + 0.3, start + 1), curl: mix(1, STRAIGHTER, done(progress, start + 0.6, start + 1)), from: [away * sin, 0, away * cos] }));
    },
  }, 1.5 * o.length, paperDone, 0.6, {
    // The paper above it is pulled open once the knot holds.
    paper: (progress) => Math.min(progress, start) + done(progress, paperDone + TIE.loop - 0.15, paperDone + TIE.loop),
    tip: () => 0,
  }, start);
}

export function ribbonView(o: Sheet, style: RibbonStyle, paper: P3[][], paperDone: number, bottom: number): RibbonView {
  return o.shape === 'bottle' ? neckRibbon(o, bottom, paperDone) : wrappedRibbon(o, style, paper, paperDone);
}
