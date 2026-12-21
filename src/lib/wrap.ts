// One view of a wrapped gift for the scene, the cutting plan and the steps, whatever its shape.
import { bottleFolder, bottleForm, bottlePieces, bottlePose, bottleRoll, innerForm, BOTTLE_STEP, tieLine, tieRing } from './bottle';
import { DIAGONAL_STEP, diagonalLines, diagonalPieces, diagonalPlace, toSheet, type DiagonalPiece } from './diagonal';
import { foldLines, pieces, place, type P2, type P3 } from './fold';
import { itemOutline, pouchFolder, pouchPieces, pouchPose } from './pouch';
import { ribbonView, type RibbonStyle, type RibbonView } from './ribbon';
import { apothem, cornerRadius, pose, ROLL_STEP, rollPieces, rollPlace, type Pose } from './roll';
import type { BottleSheet, BoxSheet, CylinderSheet, DiagonalSheet, PouchSheet, Sheet } from './sheet';
import { bottleSteps, boxSteps, cylinderSteps, diagonalSteps, pouchSteps, ribbonSteps, type Step } from './steps';

/** A flat piece of the sheet, the lines to draw on it, and where its points are in 3D. */
export interface Part {
  corners: P2[];
  lines: [P2, P2][];
  /** Lines that are covered by other paper from some moment on, so no longer drawn. */
  covered?: { lines: [P2, P2][]; from: number };
  /** Lines of folds that only form from some moment on. */
  formed?: { lines: [P2, P2][]; from: number };
  at: (p: P2, progress: number) => P3;
}

export interface Wrap {
  parts: Part[];
  steps: Step[];
  /** The size of the wrapped gift across, up and along the tube. */
  size: P3;
  /** A round gift, turned around the axis of the tube: its side as [z, radius], from the +z end. A box when missing. */
  turned?: { side: P2[]; sides: number; color?: number };
  /** A soft gift: its size across, up and along. */
  soft?: P3;
  /** Its middle, once it has been put down. */
  pose: (progress: number) => Pose;
  /** From when to when the view closes in from the flat sheet to the gift. Steps 1 to 4 when missing. */
  closeIn?: [number, number];
  /** The stickers over the pleats: how big, how far out from the ends, and how far they are on. */
  sticker?: { radius: number; out: number; shown: (progress: number) => number };
  /** The string around the neck: how big, where along the tube, and how far it is on. */
  tie?: { radius: number; z: number; shown: (progress: number) => number };
  /** A ribbon, tied after the last step of the paper. */
  ribbon?: RibbonView;
  /** For the cutting plan: fold lines, where the gift goes, and a line with a name. `label` stands in the middle between `from` and `to`. */
  folds: P2[][];
  spot: { from: P2; to: P2; label: string; outline?: P2[] };
  mark?: { line: [P2, P2]; label: string };
}

const edges = (c: P2[]) => c.map((a, i): [P2, P2] => [a, c[(i + 1) % c.length]]);

/** Every edge between two pieces once: drawn twice, the dashes would fill each other's gaps. */
function uniqueEdges(lines: [P2, P2][]): P2[][] {
  const unique = new Map<string, P2[]>();
  for (const line of lines) {
    const ends = [...line].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    unique.set(ends.flat().map((v) => v.toFixed(4)).join(), ends);
  }
  return [...unique.values()];
}

function wrapBox(o: BoxSheet): Wrap {
  const parts = pieces(o).map((piece): Part => ({ corners: piece.corners, lines: edges(piece.corners), at: (p, progress) => place(o, piece, p, progress) }));
  const [, , left, right] = foldLines(o);
  return {
    parts,
    steps: boxSteps(o),
    size: [o.width, o.height, o.length],
    pose: () => ({ x: 0, y: o.height / 2, turn: 0 }),
    folds: uniqueEdges(parts.flatMap((p) => p.lines)),
    spot: { from: [left, -o.length / 2], to: [right, o.length / 2], label: 'box here' },
  };
}

function wrapDiagonal(o: DiagonalSheet): Wrap {
  const pieces = diagonalPieces(o);
  const at = (piece: DiagonalPiece): Part['at'] => (p, progress) => diagonalPlace(o, piece, p, progress);
  const parts = pieces.map((piece): Part => ({ corners: piece.corners, lines: [], at: at(piece) }));
  // Lines are parts of their own, as each gets covered at another moment.
  const lines = diagonalLines(o).map(({ piece, line, until }): Part => ({ corners: [], lines: [], covered: { lines: [line], from: until }, at: at(piece) }));
  const [w, l] = [o.width / 2, o.length / 2];
  return {
    parts: [...parts, ...lines],
    steps: diagonalSteps(o),
    size: [o.width, o.height, o.length],
    pose: () => ({ x: 0, y: o.height / 2, turn: 0 }),
    closeIn: [DIAGONAL_STEP.third - 0.5, DIAGONAL_STEP.last], // the last and largest corner lies flat until then
    folds: uniqueEdges(pieces.flatMap((p) => edges(p.corners))),
    spot: { from: [-w, -w], to: [w, w], label: 'box here', outline: ([[-w, -l], [w, -l], [w, l], [-w, l]] as P2[]).map((p) => toSheet(o, p)) },
  };
}

/** Every point of the paper is asked for at the same moment, so one folder at a time is enough. */
function latest<T>(make: (progress: number) => T): (progress: number) => T {
  let now = { progress: 0, value: make(0) };
  return (progress) => {
    if (progress !== now.progress) now = { progress, value: make(progress) };
    return now.value;
  };
}

/** The pleats to fold, which on thin tubes are fewer than those the 3D view needs. */
function pleatFolds(o: CylinderSheet | BottleSheet, from: number, to: number): P2[][] {
  const pleat = (Math.PI * o.diameter) / o.pleats;
  const folds: P2[][] = [];
  for (let s = -o.around / 2 + pleat; s < o.around / 2 - 1e-6; s += pleat) folds.push([[s, from], [s, to]]);
  return folds;
}

/** How much smaller than the paper around it a round gift is drawn, so that they do not touch. */
const slack = (length: number, width: number) => Math.max(length, width) * 0.002;

function wrapCylinder(o: CylinderSheet): Wrap {
  const edge = o.around / 2;
  const half = o.length / 2;
  const thin = slack(o.length, 2 * cornerRadius(o));
  const parts = rollPieces(o).map((piece): Part => ({ corners: piece.corners, lines: piece.lines, covered: { lines: piece.inner, from: ROLL_STEP.roll }, at: (p, progress) => rollPlace(o, piece, p, progress) }));
  const folds: P2[][] = [[[-edge, -half], [edge, -half]], [[-edge, half], [edge, half]], ...pleatFolds(o, -half, -half - o.flap), ...pleatFolds(o, half, half + o.flap)];
  return {
    parts,
    steps: cylinderSteps(o),
    size: [2 * cornerRadius(o), 2 * apothem(o), o.length],
    turned: { side: [[half - thin, cornerRadius(o) - thin], [thin - half, cornerRadius(o) - thin]], sides: o.sides },
    pose: (progress) => pose(o, progress),
    sticker: { radius: o.diameter * 0.17, out: Math.max(o.length, 2 * cornerRadius(o)) * 0.016, shown: (progress) => Math.max(0, progress - ROLL_STEP.pleat) },
    folds,
    // Seen from above, against the edge it is rolled from.
    spot: { from: [-edge, -half], to: [Math.min(edge, -edge + o.diameter), half], label: 'start here' },
  };
}

function wrapBottle(o: BottleSheet): Wrap {
  const edge = o.around / 2;
  const tube = bottleRoll(o).length;
  const thin = slack(tube, o.diameter);
  const folder = latest((progress) => bottleFolder(o, progress));
  // Gathered paper lies on the shoulder and the neck, so the bottle is drawn slimmer than a cylinder, and with room for the base under it.
  const slim = innerForm(o).side.map(([h, r]): P2 => [tube / 2 - Math.max(h, 3 * thin), Math.max(r - 2 * thin, r * 0.8)]);
  const tie = tieRing(o);
  // On the sheet, measured up from the fold around the base.
  const base = o.along / 2 - o.flap;
  const gather = base - tieLine(o);
  const { side, body } = bottleForm(o.diameter, o.length);
  const middle = -edge + o.diameter / 2;
  return {
    parts: bottlePieces(o).map((piece): Part => ({
      corners: piece.corners, lines: piece.lines, covered: { lines: piece.inner, from: ROLL_STEP.roll },
      formed: { lines: piece.gathers, from: BOTTLE_STEP.stand + 0.25 }, at: (p, progress) => folder(progress)(piece, p),
    })),
    steps: bottleSteps(o),
    size: [2 * cornerRadius(o), 2 * apothem(o), tube],
    turned: { side: slim, sides: o.sides, color: 0x4f7d5c },
    pose: (progress) => bottlePose(o, progress),
    tie: { radius: tie.radius, z: tube / 2 - tie.height, shown: (progress) => Math.min(1, Math.max(0, progress - BOTTLE_STEP.gather) * 2) },
    folds: [[[-edge, base], [edge, base]], ...pleatFolds(o, base, o.along / 2)],
    // Seen from above, against the edge it is rolled from.
    spot: {
      from: [-edge, base - body], to: [-edge + o.diameter, base], label: 'start here',
      outline: [...side.map(([h, r]): P2 => [middle - r, base - h]), ...side.map(([h, r]): P2 => [middle + r, base - h]).reverse()],
    },
    mark: { line: [[-edge, gather], [edge, gather]], label: 'gather here' },
  };
}

function wrapPouch(o: PouchSheet): Wrap {
  const folder = latest((progress) => pouchFolder(o, progress));
  const [length, width, thickness] = o.item;
  const [side, end] = [o.width / 2, o.length / 2];
  return {
    parts: pouchPieces(o).map((piece): Part => ({ corners: piece.corners, lines: piece.lines, covered: piece.covered, at: (p, progress) => folder(progress)(piece, p) })),
    steps: pouchSteps(o),
    size: [o.width, thickness, o.length],
    soft: [width, thickness, length],
    pose: (progress) => pouchPose(o, progress),
    folds: [
      ...[-side, side].map((s): P2[] => [[s, -o.along / 2], [s, o.along / 2]]),
      ...[-end, end].map((t): P2[] => [[-o.around / 2, t], [o.around / 2, t]]),
    ],
    spot: { from: [-width / 2, -length / 2], to: [width / 2, length / 2], label: 'gift inside', outline: itemOutline(o) },
  };
}

function wrapPaper(o: Sheet): Wrap {
  switch (o.shape) {
    case 'box': return wrapBox(o);
    case 'diagonal': return wrapDiagonal(o);
    case 'cylinder': return wrapCylinder(o);
    case 'bottle': return wrapBottle(o);
    case 'pouch': return wrapPouch(o);
  }
}

export function wrap(o: Sheet, ribbon: RibbonStyle | null = null): Wrap {
  const paper = wrapPaper(o);
  if (!ribbon) return paper;
  const last = paper.steps.length - 1;
  const finished = paper.parts.map((part) => part.corners.map((p) => part.at(p, last)));
  if (paper.sticker) {
    const { radius, out } = paper.sticker;
    const [, high, long] = paper.size;
    for (const end of [-1, 1]) finished.push([-radius, radius].flatMap((x): P3[] => [-radius, radius].map((y) => [x, high / 2 + y, end * (long / 2 + out)])));
  }
  // The ribbon is what ties a bottle, instead of the string.
  return { ...paper, tie: undefined, steps: ribbonSteps(o, ribbon, paper.steps), ribbon: ribbonView(o, ribbon, finished, last, paper.pose(last).y - paper.size[2] / 2) };
}
