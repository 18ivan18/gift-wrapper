// Tying the bow: where the two loose ends of the ribbon are at every moment, from crossing them to trimming the tails.
// An end is a strip of fixed length along a line through some dots. It never grows: when a loop gets smaller, what follows is drawn after it.
// Coordinates are those of the bow: a to the right, v towards the viewer, n out from the gift; 0 is where the ribbon crosses itself. All in cm.
//
// The knot is that of a shoelace: `one` comes from the left and `two` from the right. `one` goes over `two`, under it and up again (a half knot).
// Then `two` is laid into a loop, `one` goes over that loop from the front to the back, and is pushed under it to the front as a loop of its own.
import type { P2, P3 } from './fold';

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const ease = (x: number) => x * x * (3 - 2 * x);
/** How far something that lasts from progress `from` to `to` has got, 0 to 1. */
export const done = (progress: number, from: number, to: number) => ease(clamp((progress - from) / (to - from), 0, 1));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix3 = (a: P3, b: P3, k: number): P3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
export const unit = (a: P3): P3 => {
  const d = Math.hypot(...a) || 1;
  return [a[0] / d, a[1] / d, a[2] / d];
};

/** A point of the middle line of a ribbon, the way its width goes there, and how wide it is, in ribbon widths: it is gathered in a knot. */
export interface Dot {
  p: P3;
  side: P3;
  wide: number;
}

/** Which way a strip is turned makes no difference, so the shorter way is taken. */
function between(a: Dot, b: Dot, k: number): Dot {
  const turned = dot(a.side, b.side) < 0 ? -1 : 1;
  return { p: mix3(a.p, b.p, k), side: add(add([0, 0, 0], a.side, 1 - k), b.side, k * turned), wide: mix(a.wide, b.wide, k) };
}

/** A smooth line through the dots. */
function smooth(dots: Dot[]): Dot[] {
  const PARTS = 8;
  const out: Dot[] = [dots[0]];
  for (let i = 1; i < dots.length; i++) {
    const [b, c] = [dots[i - 1], dots[i]];
    const [a, d] = [dots[i - 2] ?? b, dots[i + 1] ?? c];
    const gap = Math.hypot(...add(c.p, b.p, -1));
    if (gap < 1e-9) continue;
    // Tangents by distance, so that dots close to each other make no kinks.
    const slope = (p: Dot, q: Dot, r: Dot): P3 => {
      const [d1, d2] = [Math.hypot(...add(q.p, p.p, -1)), Math.hypot(...add(r.p, q.p, -1))];
      if (d1 < 1e-9 || d2 < 1e-9) return unit(add(r.p, p.p, -1));
      const [t1, t2] = [add(q.p, p.p, -1), add(r.p, q.p, -1)];
      return [0, 1, 2].map((j) => (t1[j] / d1 * d2 + t2[j] / d2 * d1) / (d1 + d2)) as P3;
    };
    const [m1, m2] = [slope(a, b, c), slope(b, c, d)];
    for (let j = 1; j <= PARTS; j++) {
      const t = j / PARTS;
      const [t2, t3] = [t * t, t * t * t];
      const p = [0, 1, 2].map((x) => (2 * t3 - 3 * t2 + 1) * b.p[x] + (t3 - 2 * t2 + t) * gap * m1[x] + (3 * t2 - 2 * t3) * c.p[x] + (t3 - t2) * gap * m2[x]) as P3;
      out.push({ ...between(b, c, t), p });
    }
  }
  return out;
}

/** Shares of the length where a strip has its rows: closer together where it is knotted. */
const ROWS = Array.from({ length: 171 }, (_, i) => (i / 170) ** 1.35);

/** The line, cut off at a length, or drawn on straight ahead if it is shorter. */
function measured(line: Dot[], length: number): Dot[] {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(...add(line[i].p, line[i - 1].p, -1)));
  const all = at[at.length - 1];
  const end = line[line.length - 1];
  const ahead = unit(add(end.p, line[line.length - 2].p, -1));
  let i = 1;
  return ROWS.map((share) => {
    const s = share * length;
    if (s >= all) return { ...end, p: add(end.p, ahead, s - all) };
    while (at[i] < s) i++;
    return between(line[i - 1], line[i], at[i] > at[i - 1] ? (s - at[i - 1]) / (at[i] - at[i - 1]) : 0);
  });
}

/** So many dots, evenly spread along a line. Dots of one route are matched, so uneven ones would make waves. */
function spread(line: Dot[], count: number): Dot[] {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(...add(line[i].p, line[i - 1].p, -1)));
  let i = 1;
  return Array.from({ length: count }, (_, j) => {
    const s = (at[at.length - 1] * j) / (count - 1);
    while (i < line.length - 1 && at[i] < s) i++;
    return between(line[i - 1], line[i], clamp((s - at[i - 1]) / (at[i] - at[i - 1] || 1), 0, 1));
  });
}

/** Where an end is at some moment. Between two poses on the same route its dots move, so the ribbon is drawn along the route; otherwise each bit of ribbon moves on its own. */
interface Pose {
  time: number;
  route: string;
  dots: Dot[];
}

function posed(poses: Pose[], time: number, length: number): Dot[] {
  const i = poses.findIndex((p) => p.time > time);
  if (i < 0) return measured(smooth(poses[poses.length - 1].dots), length);
  if (i === 0) return measured(smooth(poses[0].dots), length);
  const [a, b] = [poses[i - 1], poses[i]];
  const k = ease((time - a.time) / (b.time - a.time));
  if (a.route === b.route) return measured(smooth(a.dots.map((d, j) => between(d, b.dots[j], k))), length);
  const [from, to] = [a, b].map((p) => measured(smooth(p.dots), length));
  return measured(from.map((d, j) => between(d, to[j], k)), length);
}

export interface Bow {
  /** From the tip of one loop to the tip of the other. */
  span: number;
  /** Of each end left hanging, once trimmed. */
  tail: number;
  /** A ribbon width that suits it. */
  width: number;
}

/** Where a bow sits, and what is under it. */
export interface Seat {
  origin: P3;
  a: P3;
  v: P3;
  n: P3;
  /** How far out the gift is there. */
  surface: (a: number, v: number) => number;
  /** Where it ends, that way and that way. */
  reach: P2;
  /** The steepest a tail falls towards the gift, as an angle: over an edge, or not at all when it hangs down beside it. */
  steepest: number;
  /** How far the loops are turned away from the tails, and the tails from each other. */
  lean: number;
  splay: number;
  gap: number;
  /** How far from the middle the ribbon leaves the gift to be knotted. */
  from: number;
}
export const toWorld = (seat: Seat, [a, v, n]: P3): P3 => add(add(add(seat.origin, seat.a, a), seat.v, v), seat.n, n);
export const toSeat = (seat: Seat, p: P3): P3 => {
  const d = add(p, seat.origin, -1);
  return [dot(d, seat.a), dot(d, seat.v), dot(d, seat.n)];
};

const [A, V]: [P3, P3] = [[1, 0, 0], [0, 1, 0]];
/** Gathered in the knot. */
const TIGHT = 0.55;

/** A loose end lying on the gift: it leaves the knot, drops and follows the surface, over the edge if there is one. */
function drape(seat: Seat, bow: Bow, angle: number, start: number, length: number): Dot[] {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const side: P3 = [cos, -sin, 0];
  const step = bow.span / 60;
  const path: P2[] = [[0, bow.width * 0.3]];
  let fall = 0.5;
  for (let s = 0; s < length; ) {
    const [d, n] = path[path.length - 1];
    fall = Math.max(seat.steepest, fall - step / (bow.width * 1.6));
    const next = d + step * Math.cos(fall);
    // The whole width has to lie on it.
    const floor = Math.max(...[-0.5, 0, 0.5].map((c) => seat.surface(sin * next + side[0] * c * bow.width, cos * next + side[1] * c * bow.width))) + seat.gap * 3;
    const out = Math.max(n + step * Math.sin(fall), floor);
    if (out === floor) fall = Math.max(fall, Math.atan2(out - n, next - d));
    path.push([next, out]);
    s += Math.hypot(next - d, out - n);
  }
  const TAIL = 40; // the same number for every tail, as dots of one route are matched
  return spread(path.filter(([d]) => d >= start).map(([d, n]) => ({ p: [sin * d, cos * d, n], side, wide: 1 })), TAIL);
}

/** The middle line of a loop of the bow, as [along, out], `k` from 0 to 1. */
function loopAt(bow: Bow, k: number): P2 {
  const reach = (bow.span / 2) * 1.36;
  const [b1, b2] = [3 * (1 - k) ** 2 * k, 3 * (1 - k) * k ** 2];
  return [reach * (b1 + b2 * 0.94), bow.width * mix(0, 0.14, k) + bow.span * (b1 * 0.02 + b2 * 0.42)];
}

/** A loop that starts and ends at `root`, points the way of `angle` (from v towards a) and is tipped up by `up`. */
function loop(bow: Bow, root: P3, angle: number, up: number, size: number): Dot[] {
  const COUNT = 13;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  return Array.from({ length: COUNT }, (_, i) => {
    const [d, n] = loopAt(bow, i / (COUNT - 1)).map((x) => x * size);
    const [along, out] = [d * Math.cos(up) - n * Math.sin(up), d * Math.sin(up) + n * Math.cos(up)];
    return { p: add(root, [sin * along, cos * along, out]), side: [cos, -sin, 0], wide: mix(0.4, 1.08, ease(clamp(d / (bow.span * 0.3), 0, 1))) };
  });
}

/** How long each stage of tying takes, one step each; `TIED` is when the bow is finished. */
export const TIE = { over: 0, tuck: 1, loop: 2, around: 3, through: 4, trim: 5 } as const;
export const TIED = 6;

export interface Tying {
  /** Both ends: `one` from the left, `two` from the right. */
  ends: (time: number) => [Dot[], Dot[]];
  /** How far the ribbon that lies crosswise below is lifted in the middle, to let the end under it. */
  lift: (time: number) => number;
  /** Where each end is trimmed: the length up to the tail and the tail. */
  cut: [number, number];
}

/** `start` is how the ends come off the gift, `length` how long they are from there. */
export function tying(seat: Seat, bow: Bow, start: [Dot[], Dot[]], length: number): Tying {
  const { span: S, width: w } = bow;
  const D = seat.from;
  /** The size of things while they are loose, also for a thin ribbon. */
  const u = Math.max(w, 0.11 * S);
  /** And in the bow, to see how its loops go through each other. */
  const U = Math.max(w, 0.24 * S);
  /** Something close to the knot follows the curve of the gift. */
  const near = (a: number, v: number, n: number, side: P3, wide: number): Dot => ({ p: [a, v, n + seat.surface(clamp(a, -D, D), 0)], side, wide });
  const loose = (...p: P3): Dot => ({ p, side: V, wide: 1 });
  const flat = (points: P3[], count: number): Dot[] => {
    // Lying loosely: its width goes across the way it runs, seen from above.
    const line = smooth(points.map((p) => loose(...p)));
    return spread(line.map((d, j) => {
      const [p, q] = [line[Math.max(0, j - 1)].p, line[Math.min(line.length - 1, j + 1)].p];
      return { ...d, side: unit([-(q[1] - p[1]), q[0] - p[0], 0]) };
    }), count);
  };

  // The half knot, pulled tight: both ends wind around each other, one and a half turns. The second end is the first one turned by half a turn.
  const TURNS = [-0.5, 0, 0.5, 0.65, 0.82, 1, 1.5, 2].map((t) => t * Math.PI);
  const wound = (sign: 1 | -1): Dot[] => [
    near(-D * sign, 0, 0, V, 1), near(-0.85 * w * sign, 0, 0.03 * w, V, TIGHT),
    ...TURNS.map((t) => near(sign * w * mix(-0.58, 0.58, (t / Math.PI + 1) / 3), -sign * 0.33 * w * Math.sin(t), 0.17 * w * (1 + Math.cos(t)) + 0.02 * w, A, 0.4)),
  ];
  const parked = (sign: 1 | -1): Dot[] => [...wound(sign), ...drape(seat, bow, sign * 1.05, 0.9 * w, length)];

  /** The first end over the second, around at the back and under both to the front. The bigger its arc, the less of it has come through. */
  const tuck = (arc: number): Dot[] => {
    const back = flat([[0.1 * u, -0.1 * u, 0.8 * u], [0.75 * S * arc, -0.3 * S * arc, 0.3 * S * arc + 0.3 * u], [0.7 * S * arc, -1.05 * S * arc - 0.5 * u, 0.16 * S * arc + 0.2 * u], [0.12 * S * arc, -0.95 * S * arc - 0.8 * u, 0.1 * u], [0, 0, 0.08 * u]], 9);
    return [
      near(-D, 0, 0, V, 1), near(-0.8 * u, 0, 0.2 * u, V, 1), near(-0.45 * u, 0.05 * u, 0.5 * u, V, 0.9), near(0.05 * u, -0.05 * u, 0.8 * u, V, 0.8),
      { ...back[2] }, { ...back[4] }, { ...back[6] }, near(0, 0, 0.08 * u, A, 0.7), near(-0.25 * u, 1.1 * u, 0.15 * u, A, 0.9), { ...loose(-0.1 * S, 0.3 * S + u, 0.08 * S), side: A },
      ...drape(seat, bow, -0.2, 0.42 * S + u, length),
    ];
  };
  /** Meanwhile the second end lies to the left. */
  const aside = (tail: Dot[]): Dot[] => [
    near(D, 0, 0, V, 1), near(0.85 * u, 0, 0.12 * u, V, 1), near(0.7 * u, 0, 0.25 * u, V, 0.9), near(0.35 * u, 0, 0.42 * u, V, 0.8), near(0.1 * u, 0, 0.46 * u, V, 0.8), near(0, 0, 0.46 * u, V, 0.8), near(-0.1 * u, 0, 0.46 * u, V, 0.8),
    near(-0.3 * u, 0, 0.46 * u, V, 0.8), near(-0.7 * u, -0.12 * u, 0.5 * u, V, 0.9), near(-1.1 * u, -0.25 * u, 0.5 * u, V, 1),
    ...tail,
  ];
  const lying = (angle: number) => aside(drape(seat, bow, angle, 1.5 * u, length));

  // The bow: heights of what lies on each other, from the first knot up.
  const heights = (open: number) => ({ under: w * mix(0.36, 0.42, open) + 0.12 * U * open, neck: w * 0.52 + 0.55 * U * open, over: w * 0.86 + 0.95 * U * open });
  /** The second end with its loop to the right and its tail to the left. */
  const second = (open: number, up: number, tail: number): Dot[] => {
    const { neck } = heights(open);
    return [
      ...wound(-1), near(-0.55 * w, 0, 0.42 * w, V, TIGHT),
      ...loop(bow, [0, 0, neck], Math.PI / 2 + seat.lean * (1 - open), up, 1),
      near(-0.4 * w, 0.22 * w, neck, V, TIGHT), near(-0.45 * w, 0.8 * w, 0.4 * w, A, 0.8),
      ...drape(seat, bow, tail, 1.5 * w, length),
    ];
  };
  /** The first end, once over the neck of that loop. Its own loop is still nothing, or somewhere on the way. */
  const first = (open: number, own: Dot[], tail: Dot[]): Dot[] => {
    const { over, neck } = heights(open);
    // Pulled tight, it covers the knot below.
    const wide = mix(0.5 * w, 0.3 * w + 0.4 * U, open);
    const low = mix(0.36 * w, neck, open);
    return [...wound(1), near(0.5 * w, 0.18 * w, 0.42 * w, V, TIGHT), near(0.12 * w, wide, low, A, 0.8), near(0.04 * w, 0, over, A, 0.8), near(0, -wide, low, A, 0.7), ...own, ...tail];
  };
  /** From behind the knot to the right. */
  const behind = (open: number): Dot[] => {
    const y = -0.45 * w - 0.5 * U * open;
    return [near(0.05 * w, y, 0.4 * w, A, 0.7), near(0.55 * w, y - 0.1 * w, 0.3 * w, [0.6, 0.8, 0], 0.8)];
  };
  const toBack = [...behind(1), ...flat([[0.3 * S, -0.45 * S, 0.1 * S], [0.65 * S, -0.7 * S, 0.1 * S], [1.05 * S, -0.7 * S, 0.1 * S], [1.2 * S, -0.35 * S, 0.1 * S]], 40)];
  /** The part that becomes the loop, before it is one: a small fold behind the knot. */
  const fold = (reach: P3): Dot[] => loop(bow, [0, 0, 0], 0, 0, 1).map((_, i, all) => {
    const k = Math.sin((i / (all.length - 1)) * Math.PI);
    const back = near(0, -0.45 * w - 0.5 * U, 0.5 * w, A, 0.6);
    return { ...back, p: add(add(back.p, [0, 0, (i / all.length) * 0.06 * w]), add(reach, back.p, -1), k) };
  });
  const root = (open: number): P3 => [0, 0, heights(open).under];
  const front = drape(seat, bow, seat.splay, 1.5 * w, length);
  const aroundLoop = [near(0.3 * w, -0.42 * w, 0.3 * w, A, 0.7), near(0.7 * w, 0.2 * w, 0.16 * w, [0.8, -0.4, 0], 0.8)];
  const bowOne = first(0, loop(bow, root(0), -Math.PI / 2 - seat.lean, 0, 1), [...aroundLoop, ...front]);
  const bowTwo = second(0, 0, -seat.splay);

  const one: Pose[] = [
    { time: 0.2, route: 'start', dots: start[0] },
    { time: 0.9, route: 'tuck', dots: tuck(1.3) },
    { time: 1, route: 'tuck', dots: tuck(1.3) },
    { time: 1.6, route: 'tuck', dots: tuck(0.16) },
    { time: 1.95, route: 'tuck', dots: parked(1) },
    { time: 3, route: 'tuck', dots: parked(1) },
    // Up and over the loop.
    { time: 3.45, route: 'up', dots: [...wound(1), near(0.6 * w, 0.4 * w, 0.42 * w, V, TIGHT), near(0.3 * w, 0.9 * u, 0.9 * u, A, 0.7), loose(0, 0.5 * S, 0.55 * S), loose(-0.1 * S, 0.3 * S, 0.95 * S), loose(-0.1 * S, -0.3 * S, 1.1 * S), loose(0.1 * S, -0.8 * S, 0.8 * S)].map((d, i) => (i > 10 ? { ...d, side: A } : d)) },
    { time: 3.95, route: 'around', dots: first(1, fold([0, -0.8 * U, 0.45 * w]), toBack) },
    { time: 4, route: 'around', dots: first(1, fold([0, -0.8 * U, 0.45 * w]), toBack) },
    // Pushed under the loop, to the front.
    { time: 4.28, route: 'around', dots: first(1, fold([-0.8 * U, 0.7 * U, heights(1).under + 0.2 * U]), toBack) },
    { time: 4.58, route: 'around', dots: first(1, loop(bow, root(1), -1.15, 0.45, 1), toBack) },
    { time: 4.95, route: 'around', dots: bowOne },
  ];
  const two: Pose[] = [
    { time: 0.2, route: 'start', dots: start[1] },
    // Held out to the left first: straight from curling up to hanging down, it would fold up on the way.
    { time: 0.55, route: 'out', dots: aside(flat([[-1.5 * u, -0.25 * u, 0.5 * u], [-1.3 * S, -0.5 * S, 0.3 * S], [-2.8 * S, -1.1 * S, 0.2 * S]], 40)) },
    { time: 0.9, route: 'wound', dots: lying(-2.05) },
    { time: 1.15, route: 'wound', dots: lying(-2.05) },
    { time: 1.6, route: 'wound', dots: lying(-1.55) },
    { time: 1.95, route: 'wound', dots: parked(-1) },
    { time: 2.05, route: 'wound', dots: parked(-1) },
    { time: 2.9, route: 'loop', dots: second(1, 0.45, -0.35) },
    { time: 4.65, route: 'loop', dots: second(1, 0.45, -0.35) },
    { time: 4.95, route: 'loop', dots: bowTwo },
  ];

  const before = (dots: Dot[]) => {
    const line = smooth(dots.slice(0, -front.length + 1)); // up to where the tail starts
    return line.slice(1).reduce((sum, d, i) => sum + Math.hypot(...add(d.p, line[i].p, -1)), 0) - 1.5 * w;
  };
  return {
    ends: (time) => [posed(one, time, length), posed(two, time, length)],
    lift: (time) => 0.28 * u * (done(time, 0.7, 1) - done(time, 1.6, 1.9)),
    cut: [before(bowOne) + bow.tail, before(bowTwo) + bow.tail],
  };
}
