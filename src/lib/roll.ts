// Rolling paper around a cylinder and pleating its ends.
// The cylinder is a tube with `sheet.sides` flat sides, as far around as the real one, so the paper only folds
// and never stretches. That takes a pleat at every edge between two sides.
// Sheet and world coordinates are those of fold.ts; it rolls towards +x.
import type { P2, P3 } from './fold';

export const ROLL_STEP = { cut: 0, place: 1, roll: 2, seam: 3, pleat: 4, sticker: 5 } as const;
export const LAST_ROLL_STEP = ROLL_STEP.sticker;

/** What rolling needs to know of a sheet. A cylinder's sheet is one; a bottle's makes one (bottle.ts). */
export interface Roll {
  /** Sheet size around the gift, seam included. */
  around: number;
  diameter: number;
  sides: number;
  length: number;
  flap: number;
  /** The ends with a flap to pleat, if not both. */
  ends?: readonly (-1 | 1)[];
}

/** The angle between two neighbouring sides. */
const turnPerSide = (o: Roll): number => (2 * Math.PI) / o.sides;
/** How fast a crease from a corner to the middle moves away from the edge of its flap. */
const slant = (o: Roll): number => Math.tan(Math.PI / o.sides);
/** Sides it rolls on after the paper has run out, to bring the seam up to where it can be seen. */
const rollOn = (o: Roll): number => Math.round(o.sides * 0.58);

export const sideWidth = (o: Roll): number => (Math.PI * o.diameter) / o.sides;
/** From the axis to the middle of a flat side, and to an edge between two. */
export const apothem = (o: Roll): number => sideWidth(o) / 2 / slant(o);
export const cornerRadius = (o: Roll): number => sideWidth(o) / 2 / Math.sin(Math.PI / o.sides);
export const rollGap = (o: Roll): number => Math.max(o.length, o.diameter) * 0.002;
/** Sides the sheet covers. Those from `o.sides` on are the seam, lying over the first ones. */
const strips = (o: Roll): number => Math.ceil(o.around / sideWidth(o) - 1e-6);

/**
 * At each end, a side's flap is cut by the crease running from its first corner to the middle.
 * `face` is the triangle that stays visible, `under` the rest of the flap, hidden by the next one,
 * and `pleat` the wedge before the crease, folded between the two flaps.
 */
export interface RollPiece {
  side: number;
  end: -1 | 0 | 1;
  part: 'tube' | 'face' | 'under' | 'pleat';
  corners: P2[];
  /** Its edges worth drawing: those of the sheet, and the creases that show when it is done. */
  lines: [P2, P2][];
  /** The edge it is rolled from, which ends up under the seam. */
  inner: [P2, P2][];
}

/** The part of a convex polygon before s = max. */
function cutAt(corners: P2[], max: number): P2[] {
  return corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length];
    const kept: P2[] = a[0] <= max + 1e-9 ? [a] : [];
    if ((a[0] < max - 1e-9 && b[0] > max + 1e-9) || (a[0] > max + 1e-9 && b[0] < max - 1e-9))
      kept.push([max, a[1] + ((max - a[0]) / (b[0] - a[0])) * (b[1] - a[1])]);
    return kept;
  });
}

export function rollPieces(o: Roll): RollPiece[] {
  const w = sideWidth(o);
  const a = apothem(o);
  const f = o.flap;
  const lean = f * slant(o);
  const half = o.length / 2;
  const edge = o.around / 2;
  const out: RollPiece[] = [];
  for (let side = 0; side < strips(o); side++) {
    const s0 = -edge + side * w;
    const add = (end: RollPiece['end'], part: RollPiece['part'], shape: P2[], drawn: number[]) => {
      // Around the side and out from the fold line, to the sheet. At the far end the order flips, to keep the winding.
      const at = ([x, h]: P2): P2 => [s0 + x, end === 0 ? h : end * (half + h)];
      const whole = shape.map(at);
      const corners = cutAt(end === -1 ? [...whole].reverse() : whole, edge);
      if (corners.length < 3) return;
      const lines = drawn.map((i) => cutAt([whole[i], whole[(i + 1) % whole.length]], edge)).filter((l) => l.length >= 2).map((l) => [l[0], l[1]] as [P2, P2]);
      const edgesAt = (e: number) =>
        corners.map((c, i): [P2, P2] => [c, corners[(i + 1) % corners.length]]).filter((l) => l.every((c) => Math.abs(c[0] - e) < 1e-9));
      out.push({ side, end, part, corners, lines: [...lines, ...edgesAt(edge)], inner: edgesAt(-edge) });
    };
    add(0, 'tube', [[0, -half], [w, -half], [w, half], [0, half]], [0, 2]);
    for (const end of o.ends ?? ([-1, 1] as const)) {
      add(end, 'face', [[0, 0], [w, 0], [w / 2, a]], [2]);
      add(end, 'under', f > a + 1e-9 ? [[w, 0], [w, f], [lean, f], [w / 2, a]] : [[w, 0], [w, f], [w / 2, a]], f > a + 1e-9 ? [1] : []);
      add(end, 'pleat', [[0, 0], [lean, f], [0, f]], [1]);
    }
  }
  return out;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);

/** How many sides it has rolled over. */
function rolled(o: Roll, progress: number): number {
  const paper = strips(o) - 1;
  return ease(clamp01(progress - ROLL_STEP.place)) * paper + ease(clamp01(progress - ROLL_STEP.roll)) * rollOn(o);
}

export interface Pose {
  x: number;
  y: number;
  /** Clockwise, seen from the +z end. */
  turn: number;
  /** Where its middle is along z, and how far it is stood up on its +z end. */
  z?: number;
  tilt?: number;
}

/** Where the axis is. It tips over one edge of the tube after another. */
export function pose(o: Roll, progress: number): Pose {
  const w = sideWidth(o);
  const q = rolled(o, progress);
  const side = Math.floor(q);
  const tip = (q - side) * turnPerSide(o);
  const a = apothem(o);
  return {
    x: -o.around / 2 + (side + 1) * w - (w / 2) * Math.cos(tip) + a * Math.sin(tip) - shift(o, q),
    y: (w / 2) * Math.sin(tip) + a * Math.cos(tip),
    turn: q * turnPerSide(o),
  };
}

/** The way from a side of the tube in to the axis, once it is rolled up. */
export function inwardAt(o: Roll, side: number, progress: number): P2 {
  const d = rolled(o, progress) * turnPerSide(o) - side * turnPerSide(o);
  return [Math.sin(d), Math.cos(d)];
}

/** The sheet slides back as it is rolled up, so the finished roll ends in the middle of the view. */
function shift(o: Roll, q: number): number {
  const all = strips(o) - 1 + rollOn(o);
  return (q / all) * (-o.around / 2 + (all + 0.5) * sideWidth(o));
}

export function rollPlace(o: Roll, piece: RollPiece, [s, t]: P2, progress: number, gap = rollGap(o)): P3 {
  const { side, end, part } = piece;
  const w = sideWidth(o);
  const q = rolled(o, progress);
  const { x: cx, y: cy, turn } = pose(o, progress);
  const second = side >= o.sides;
  /** The paper rises over the first layer just before it gets there, so the inner edge stays covered. */
  const lift = (i: number, x: number) => gap * clamp01(i + x / w - o.sides + 1) * clamp01(q - i + 1);

  /** A side of the tube: the way around it, the way in to the axis, and a point `x` along it. */
  const frame = (i: number) => {
    if (i > Math.floor(q)) return { dir: [1, 0], inward: [0, 1], at: (x: number): P2 => [-o.around / 2 + i * w + x - shift(o, q), 0] };
    const d = turn - i * turnPerSide(o);
    const dir = [Math.cos(d), -Math.sin(d)];
    const inward = [Math.sin(d), Math.cos(d)];
    const at = (x: number): P2 => {
      // Lifted away from the axis, not just outwards: that would leave cracks between the sides.
      const a = apothem(o);
      const k = 1 + lift(i, x) / a;
      return [cx + k * ((x - w / 2) * dir[0] - a * inward[0]), cy + k * ((x - w / 2) * dir[1] - a * inward[1])];
    };
    return { dir, inward, at };
  };
  /** The flaps go down one after another, from the inner edge of the paper to the outer one. */
  const angle = (i: number) => {
    const start = (Math.max(0, i) / strips(o)) * 0.6;
    return (ease(clamp01((progress - ROLL_STEP.seam - start) / 0.4)) * Math.PI) / 2;
  };
  /** The way out from the fold line on a side's flap. */
  const outward = (i: number): P3 => {
    const { inward } = frame(i);
    return [inward[0] * Math.sin(angle(i)), inward[1] * Math.sin(angle(i)), end * Math.cos(angle(i))];
  };

  const f = frame(side);
  const x = s + o.around / 2 - side * w;
  if (end === 0) return [...f.at(x), t];

  const h = Math.abs(t) - o.length / 2;
  const layer = end * gap * Math.sin(angle(side)) * (part !== 'face' ? 1 : second ? 5 : 3);
  const z = (end * o.length) / 2 + layer;
  const out = outward(side);
  if (part !== 'pleat') {
    const [px, py] = f.at(x);
    return [px + h * out[0], py + h * out[1], z + h * out[2]];
  }
  // Between the flap before it and its own. Exact when both are up or both down, a little off on the way.
  const before = outward(side - 1);
  const k = x / slant(o);
  const [px, py] = f.at(0);
  return [
    px + (h - k) * before[0] + k * out[0] + x * f.dir[0],
    py + (h - k) * before[1] + k * out[1] + x * f.dir[1],
    z + (h - k) * before[2] + k * out[2],
  ];
}
