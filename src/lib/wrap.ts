// One view of a wrapped gift for the scene, the cutting plan and the steps, whatever its shape.
import { foldLines, pieces, place, type P2, type P3 } from './fold';
import { apothem, cornerRadius, pose, ROLL_STEP, rollPieces, rollPlace, type Pose } from './roll';
import type { BoxSheet, CylinderSheet, Sheet } from './sheet';
import { boxSteps, cylinderSteps, type Step } from './steps';

/** A flat piece of the sheet, the lines to draw on it, and where its points are in 3D. */
export interface Part {
  corners: P2[];
  lines: [P2, P2][];
  /** Lines that are covered by other paper from some moment on, so no longer drawn. */
  covered?: { lines: [P2, P2][]; from: number };
  at: (p: P2, progress: number) => P3;
}

export interface Wrap {
  parts: Part[];
  steps: Step[];
  /** The gift's size across, up and along the tube. */
  size: P3;
  /** Its middle, once it has been put down. */
  pose: (progress: number) => Pose;
  /** The stickers over the pleats: how big, and how far they are on. */
  sticker?: { radius: number; shown: (progress: number) => number };
  /** For the cutting plan: fold lines, and where the gift goes. */
  folds: P2[][];
  spot: { from: P2; to: P2; label: string };
}

const edges = (c: P2[]) => c.map((a, i): [P2, P2] => [a, c[(i + 1) % c.length]]);

function wrapBox(o: BoxSheet): Wrap {
  const parts = pieces(o).map((piece): Part => ({ corners: piece.corners, lines: edges(piece.corners), at: (p, progress) => place(o, piece, p, progress) }));
  // Every edge between two pieces once: drawn twice, the dashes would fill each other's gaps.
  const unique = new Map<string, P2[]>();
  for (const line of parts.flatMap((p) => p.lines)) {
    const ends = [...line].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    unique.set(ends.flat().map((v) => v.toFixed(4)).join(), ends);
  }
  const [, , left, right] = foldLines(o);
  return {
    parts,
    steps: boxSteps(o),
    size: [o.width, o.height, o.length],
    pose: () => ({ x: 0, y: o.height / 2, turn: 0 }),
    folds: [...unique.values()],
    spot: { from: [left, -o.length / 2], to: [right, o.length / 2], label: 'box here' },
  };
}

function wrapCylinder(o: CylinderSheet): Wrap {
  const edge = o.around / 2;
  const half = o.length / 2;
  const parts = rollPieces(o).map((piece): Part => ({ corners: piece.corners, lines: piece.lines, covered: { lines: piece.inner, from: ROLL_STEP.roll }, at: (p, progress) => rollPlace(o, piece, p, progress) }));
  const folds: P2[][] = [[[-edge, -half], [edge, -half]], [[-edge, half], [edge, half]]];
  // The pleats to fold, which on thin tubes are fewer than those the 3D view needs.
  const pleat = (Math.PI * o.diameter) / o.pleats;
  for (let s = -edge + pleat; s < edge - 1e-6; s += pleat)
    for (const end of [-1, 1]) folds.push([[s, end * half], [s, end * (half + o.flap)]]);
  return {
    parts,
    steps: cylinderSteps(o),
    size: [2 * cornerRadius(o), 2 * apothem(o), o.length],
    pose: (progress) => pose(o, progress),
    sticker: { radius: o.diameter * 0.17, shown: (progress) => Math.max(0, progress - ROLL_STEP.pleat) },
    folds,
    // Seen from above, against the edge it is rolled from.
    spot: { from: [-edge, -half], to: [Math.min(edge, -edge + o.diameter), half], label: 'start here' },
  };
}

export const wrap = (o: Sheet): Wrap => (o.shape === 'box' ? wrapBox(o) : wrapCylinder(o));
