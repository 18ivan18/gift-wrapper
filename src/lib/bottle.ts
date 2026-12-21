// Wrapping a bottle: rolled and pleated at the base exactly like a cylinder (roll.ts), stood up, then gathered at the neck.
// The roll is as long as the paper above the base; the base is its +z end and the other end stays open.
import type { P2, P3 } from './fold';
import { apothem, cornerRadius, inwardAt, pose, rollGap, rollPieces, rollPlace, ROLL_STEP, sideWidth, type Pose, type Roll, type RollPiece } from './roll';
import type { BottleSheet } from './sheet';

const { cut, place, roll, seam, pleat } = ROLL_STEP;
export const BOTTLE_STEP = { cut, place, roll, seam, pleat, stand: 5, gather: 6, tie: 7 } as const;
export const LAST_BOTTLE_STEP = BOTTLE_STEP.tie;

const SHOULDER_ROWS = 8;
const RUFFLE_ROWS = 8;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export interface BottleForm {
  /** Height of the straight body, and of the neck above the shoulder. */
  body: number;
  neck: number;
  neckRadius: number;
  /** Its side from the base to the top, as [height, radius]. */
  side: P2[];
  /** The length of that side: paper lying on the bottle has to go this way, which is longer than straight up. */
  outline: number;
}

/** A bottle with the proportions of a wine bottle. */
export function bottleForm(diameter: number, height: number): BottleForm {
  const radius = diameter / 2;
  const neckRadius = radius * 0.38;
  const neck = height * 0.27;
  const shoulder = Math.min(diameter * 0.4, height * 0.25);
  const body = height - neck - shoulder;
  const side: P2[] = [[0, radius]];
  for (let i = 0; i <= SHOULDER_ROWS; i++) side.push([body + (shoulder * i) / SHOULDER_ROWS, mix(radius, neckRadius, ease(i / SHOULDER_ROWS))]);
  side.push([height, neckRadius]);
  const outline = side.slice(1).reduce((sum, [h, r], i) => sum + Math.hypot(h - side[i][0], r - side[i][1]), 0);
  return { body, neck, neckRadius, side, outline };
}

/** The paper as a roll. Mind that `length` is that of the paper here, and of the bottle in the sheet. */
export const bottleRoll = (o: BottleSheet): Roll => ({
  around: o.around, diameter: o.diameter, sides: o.sides, flap: o.flap, length: o.along - o.flap, ends: [1],
});

/** The bottle as the paper sees it: with flat sides, like the tube. Its radii are those of the edges between them. */
export const innerForm = (o: BottleSheet): BottleForm => bottleForm(2 * cornerRadius(o), o.length);

/** A ring of the paper: how far up the sheet from the base fold, and how close to the neck it ends up. */
interface Row {
  up: number;
  radius: number;
  /** On the way from the string (0) to the edge of the paper (1); 0 below the string. */
  loose: number;
}

/** The thickness of the pleated base, in gaps (see rollPlace). */
export const BASE_LAYERS = 5;
const TIE_ABOVE_SHOULDER = 0.12; // of the neck

function rows(o: BottleSheet): Row[] {
  const { side, neck, neckRadius } = innerForm(o);
  const top = o.along - o.flap;
  const out: Row[] = [];
  let up = 0;
  side.slice(0, -1).forEach(([h, radius], i) => {
    if (i > 0) up += Math.hypot(h - side[i - 1][0], radius - side[i - 1][1]);
    out.push({ up, radius, loose: 0 });
  });
  const tie = up + neck * TIE_ABOVE_SHOULDER;
  for (let i = 0; i <= RUFFLE_ROWS; i++) out.push({ up: mix(tie, top, i / RUFFLE_ROWS), radius: neckRadius, loose: i / RUFFLE_ROWS });
  return out;
}

/** How far up from the base fold the string goes around, measured on the flat sheet. */
export const tieLine = (o: BottleSheet): number => rows(o)[SHOULDER_ROWS + 2].up;

export interface BottlePiece extends RollPiece {
  /** The folds of the gather that point out. */
  gathers: [P2, P2][];
}

/** The pieces of the roll, with the tube cut into rings. */
export function bottlePieces(o: BottleSheet): BottlePiece[] {
  const r = bottleRoll(o);
  const edge = o.around / 2;
  const half = r.length / 2;
  const w = sideWidth(r);
  const heights = rows(o).map((row) => half - row.up);
  const pieces = rollPieces(r);
  const lastSide = pieces[pieces.length - 1].side;
  return pieces.flatMap((piece) => {
    if (piece.part !== 'tube') return [{ ...piece, gathers: [] }];
    const a = -edge + piece.side * w;
    const b = Math.min(a + w, edge);
    return heights.slice(1).map((t0, i): BottlePiece => {
      const t1 = heights[i];
      const lines: [P2, P2][] = [];
      if (i === 0) lines.push([[a, t1], [b, t1]]);
      if (i === heights.length - 2) lines.push([[a, t0], [b, t0]]);
      if (edge - b < 1e-9) lines.push([[b, t0], [b, t1]]);
      // Not those under the seam: the paper over them has its own.
      const pointsOut = i > 0 && piece.side % 2 === 1 && piece.side > lastSide - o.sides;
      return { ...piece, gathers: pointsOut ? [[[a, t0], [a, t1]]] : [], corners: [[a, t0], [b, t0], [b, t1], [a, t1]], lines, inner: piece.side === 0 ? [[[a, t0], [a, t1]]] : [] };
    });
  });
}

interface Ring {
  up: number;
  height: number;
  /** From the axis to the folds that point in, and to those that point out. */
  inner: number;
  outer: number;
}

/**
 * Where the rings of paper are. This part is an approximation: real paper crumples here in its own way.
 * Every second edge of the tube moves in to the bottle, and the ones between stay out, just far enough to keep
 * the sides as wide as they are. Rings come down as they close in, so the paper keeps its length too; only along the outer folds
 * it is a little too short.
 */
function rings(o: BottleSheet, progress: number): Ring[] {
  const open = cornerRadius(o);
  const { neckRadius } = innerForm(o);
  const gather = ease(clamp01(progress - BOTTLE_STEP.stand));
  const all = rows(o);
  // The ruffle stays rather closed until the string is on. It never opens further than the tube was, nor flatter than about 45°.
  const looseLength = all[all.length - 1].up - tieLine(o);
  const flare = Math.min(open * 0.85 - neckRadius, looseLength * 0.45) * mix(0.4, 1, ease(clamp01(progress - BOTTLE_STEP.gather)));
  const width = sideWidth(o);
  const angle = (2 * Math.PI) / o.sides;
  const out: Ring[] = [];
  for (const { up, radius, loose } of all) {
    const inner = mix(open, radius + flare * Math.sin((loose * Math.PI) / 2), gather);
    const outer = inner * Math.cos(angle) + Math.sqrt(Math.max(0, width ** 2 - (inner * Math.sin(angle)) ** 2));
    const below = out.at(-1);
    const height = below ? below.height + Math.sqrt(Math.max(0, (up - below.up) ** 2 - (inner - below.inner) ** 2)) : 0;
    out.push({ up, height, inner, outer });
  }
  return out;
}

/** Where the string goes around the paper: its height above the base, and the radius of the folds under it. */
export function tieRing(o: BottleSheet): { height: number; radius: number } {
  const { height, outer } = rings(o, LAST_BOTTLE_STEP)[SHOULDER_ROWS + 2];
  return { height, radius: outer };
}

/** The outer folds of the finished paper from the base up, as [height, radius]. */
export const neckProfile = (o: BottleSheet): P2[] => rings(o, LAST_BOTTLE_STEP).map(({ height, outer }) => [height, outer]);

/** The roll's pose; from the flat sheet's middle to the tube's, then upright, turning about its middle to stay in view. */
export function bottlePose(o: BottleSheet, progress: number): Required<Pose> {
  return {
    ...pose(bottleRoll(o), progress),
    z: (-o.flap / 2) * (1 - ease(clamp01(progress - BOTTLE_STEP.seam))),
    tilt: (ease(clamp01(progress - BOTTLE_STEP.pleat)) * Math.PI) / 2,
  };
}

/** Where the paper is at one moment. The rings are the same for every point, so they are worked out once. */
export function bottleFolder(o: BottleSheet, progress: number, gap = rollGap(bottleRoll(o))): (piece: RollPiece, p: P2) => P3 {
  const r = bottleRoll(o);
  const { x: cx, y: cy, z: cz, tilt } = bottlePose(o, progress);
  const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
  const all = progress > BOTTLE_STEP.stand ? rings(o, progress) : [];
  const halfTurn = Math.PI / o.sides;
  // Upright, the open end shows the bottom: it is thinner then, and just inside the tube, so that no edge of it sticks out below.
  const thin = gap * mix(1, 0.4, sin);

  const gathered = (piece: RollPiece, [s, t]: P2, [px, py]: P3): P3 => {
    const up = r.length / 2 - t;
    const i = Math.max(1, all.findIndex((ring) => ring.up >= up - 1e-9));
    const [a, b] = [all[i - 1], all[i]];
    const k = (up - a.up) / (b.up - a.up);
    const radii = [mix(a.inner, b.inner, k), mix(a.outer, b.outer, k)];
    // The two edges of this side, and how far it is from the first to the second.
    const [r0, r1] = piece.side % 2 ? [radii[1], radii[0]] : radii;
    const across = (s + o.around / 2) / sideWidth(r) - piece.side;
    const [ix, iy] = inwardAt(r, piece.side, progress);
    const lift = -(px - cx) * ix - (py - cy) * iy - apothem(r); // the seam lies on top
    const out = mix(r0, r1, across) * Math.cos(halfTurn) + lift;
    const along = mix(-r0, r1, across) * Math.sin(halfTurn) * (1 + lift / apothem(r));
    return [cx - ix * out + iy * along, cy - iy * out - ix * along, r.length / 2 - mix(a.height, b.height, k)];
  };

  return (piece, p) => {
    const rolled = rollPlace(r, piece, p, progress, piece.end ? thin : gap);
    const [x, y, tube] = all.length && !piece.end ? gathered(piece, p, rolled) : rolled;
    const z = piece.end ? tube - BASE_LAYERS * thin * sin : tube;
    return [x, cy + (y - cy) * cos - z * sin, cz + (y - cy) * sin + z * cos];
  };
}
