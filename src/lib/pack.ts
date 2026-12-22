// Lays sheets out on one roll so that they use as little of it as possible. Lengths are in cm.
// Every cut goes straight from edge to edge of the paper in hand, so any layout can be cut with scissors.

/** One sheet: its side across the roll and the roll it uses, when cut the way it would be on its own. */
export interface Piece {
  across: number;
  cut: number;
}

/** Where a piece lies: `x` from the start of its length of roll, `y` from the edge of the roll. It may have been turned. */
export interface Spot extends Piece {
  /** Its place in the list of pieces. */
  index: number;
  x: number;
  y: number;
}

/** A stretch of the roll, cut off straight across. */
export interface Length {
  cut: number;
  spots: Spot[];
}

export interface Layout {
  lengths: Length[];
  /** The roll it takes, and what it would take to cut one piece after another. */
  total: number;
  oneByOne: number;
  /** Those that do not fit on the roll, turned or not. */
  tooBig: number[];
}

const EPS = 1e-6;
/** Up to a whole millimetre, as they are shown and cut. Otherwise a long row of pieces would take more than the total says. */
const mmUp = (n: number) => Math.ceil(n * 10 - EPS) / 10;

/** How a piece is to be placed: 0 as it suits, 1 as it is, 2 turned. `split` cuts the paper left around it the other way than usual. */
interface Gene {
  piece: Spot;
  turn: 0 | 1 | 2;
  split: boolean;
}
interface Try {
  spots: Spot[];
  total: number;
  /** The total, and a bit more for each cut along the whole roll: a slightly longer layout with short cuts is easier. */
  score: number;
}
const LONG_CUT = 0.005;

/** A part of the roll with nothing on it yet. The last one of the roll has no end. */
interface Free {
  x: number;
  y: number;
  length: number;
  width: number;
}

/**
 * Places the pieces in this order, each into the free part where it makes the roll longest by the least, then where it
 * leaves the least beside it. Parts too small for any piece are forgotten: this runs hundreds of times for every change.
 */
function attempt(genes: Gene[], roll: number, smallest: number): Try {
  const free: Free[] = [{ x: 0, y: 0, length: Infinity, width: roll }];
  const spots: Spot[] = [];
  let total = 0;
  let longCuts = 0;
  for (const { piece, turn, split } of genes) {
    let [best, turned, bestEnd, bestLeft] = [0, false, Infinity, Infinity];
    const look = (cut: number, across: number, isTurned: boolean) => {
      for (let i = 0; i < free.length; i++) {
        const part = free[i];
        if (across > part.width + EPS || cut > part.length + EPS) continue;
        const end = Math.max(total, part.x + cut);
        const left = Math.min(part.width - across, part.length - cut);
        if (end < bestEnd - EPS || (end < bestEnd + EPS && left < bestLeft - EPS)) {
          best = i;
          turned = isTurned;
          bestEnd = end;
          bestLeft = left;
        }
      }
    };
    if (turn !== 2) look(piece.cut, piece.across, false);
    // Not when that would not lie on the roll at all.
    if (turn !== 1 || bestEnd === Infinity) look(piece.across, piece.cut, true);
    if (bestEnd === Infinity) look(piece.cut, piece.across, false);

    const cut = turned ? piece.across : piece.cut;
    const across = turned ? piece.cut : piece.across;
    const { x, y, length, width } = free[best];
    free[best] = free[free.length - 1];
    free.pop();
    spots.push({ index: piece.index, x, y, cut, across });
    total = bestEnd;
    // The rest falls into a part beside the piece and one after it. The larger of them is kept whole.
    const [beside, after] = [width - across, length - cut];
    const acrossFirst = (length === Infinity || after * width >= beside * length) !== split;
    if (beside > smallest - EPS) {
      free.push({ x, y: y + across, length: acrossFirst ? cut : length, width: beside });
      if (length === Infinity && !acrossFirst) longCuts++;
    }
    if (after > smallest - EPS) free.push({ x: x + cut, y, length: after, width: acrossFirst || beside <= EPS ? width : across });
  }
  return { spots, total, score: total * (1 + LONG_CUT * longCuts) };
}

/** Random enough, and the same every time: the plan must not change unless the gifts do. */
function randomFrom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** No layout is shorter than its paper, nor than all pieces that are too wide to lie side by side. */
function leastPossible(pieces: Piece[], roll: number): number {
  const area = pieces.reduce((sum, p) => sum + p.across * p.cut, 0) / roll;
  const sides = pieces.map((p) => [p.across, p.cut].sort((a, b) => a - b));
  const alone = sides.reduce((sum, [short, long]) => sum + (short > roll / 2 + EPS ? (long <= roll + EPS ? short : long) : 0), 0);
  return Math.max(area, alone);
}

/** Pieces placed in all tries together: some thousand tries for a long list, which takes a few milliseconds. */
const EFFORT = 80000;

/** The parts between the places where the roll can be cut straight across, those with the first pieces of the list first. */
function lengthsOf(spots: Spot[]): Length[] {
  const lengths: Length[] = [];
  let [start, end] = [0, 0];
  for (const spot of [...spots].sort((a, b) => a.x - b.x)) {
    if (!lengths.length || spot.x > end - EPS) {
      start = spot.x;
      lengths.push({ cut: 0, spots: [] });
    }
    const length = lengths[lengths.length - 1];
    end = Math.max(end, spot.x + spot.cut);
    length.cut = end - start;
    length.spots.push({ ...spot, x: spot.x - start });
  }
  const first = (l: Length) => Math.min(...l.spots.map((s) => s.index));
  return lengths.sort((a, b) => first(a) - first(b));
}

/**
 * Tries the pieces in a few sensible orders, then keeps changing the best try a little, and starts again from a random
 * order now and then. The first try is one piece after another, so the result is never longer than that.
 */
export function pack(pieces: Piece[], roll: number): Layout {
  // Rounding up must not push a piece off a roll that it just fits on.
  const up = (n: number) => (n <= roll + EPS ? Math.min(mmUp(n), Math.max(n, roll)) : mmUp(n));
  const all = pieces.map((p, index): Spot => ({ index, x: 0, y: 0, across: up(p.across), cut: up(p.cut) }));
  const fits = (p: Piece) => Math.min(p.across, p.cut) <= roll + EPS;
  const tooBig = all.filter((p) => !fits(p)).map((p) => p.index);
  // As on its own, except for one that would not lie on the roll like that.
  const placed = all.filter(fits).map((p) => (p.across <= roll + EPS ? p : { ...p, across: p.cut, cut: p.across }));

  let oneByOne = 0;
  const row = placed.map((p) => ({ ...p, x: (oneByOne += p.cut) - p.cut }));
  let best: Try = { spots: row, total: oneByOne, score: oneByOne };
  const enough = leastPossible(placed, roll) + EPS;

  if (placed.length > 1) {
    const random = randomFrom(placed.length);
    const any = (n: number) => Math.floor(random() * n);
    const plain = (list: Spot[]): Gene[] => list.map((piece) => ({ piece, turn: 0, split: false }));
    const orders = [
      (p: Piece) => p.across * p.cut,
      (p: Piece) => Math.max(p.across, p.cut),
      (p: Piece) => Math.min(p.across, p.cut),
      (p: Piece) => p.across,
      (p: Piece) => p.cut,
    ].map((by) => plain([...placed].sort((a, b) => by(b) - by(a))));

    let [current, currentScore] = [orders[0], Infinity];
    const smallest = Math.min(...placed.flatMap((p) => [p.across, p.cut]));
    // A handful of pieces can only be arranged in so many ways.
    const tries = Math.min(100 * placed.length ** 2, Math.ceil(EFFORT / placed.length));
    /** Tries since the last better one, and how many of them it takes to give up on it. */
    let stuck = 0;
    const patience = 40 + 8 * placed.length;
    for (let i = 0; i < tries && best.score > enough; i++) {
      let next: Gene[];
      if (i < orders.length) next = orders[i];
      else if (stuck > patience) {
        next = plain([...placed]);
        for (let k = next.length - 1; k > 0; k--) {
          const j = any(k + 1);
          [next[k], next[j]] = [next[j], next[k]];
        }
        currentScore = Infinity;
        stuck = 0;
      } else {
        next = [...current];
        const [a, b] = [any(next.length), any(next.length)];
        const change = random();
        if (change < 0.35) [next[a], next[b]] = [next[b], next[a]];
        else if (change < 0.6) next.splice(b, 0, ...next.splice(a, 1));
        else if (change < 0.8) next[a] = { ...next[a], turn: any(3) as Gene['turn'] };
        else next[a] = { ...next[a], split: !next[a].split };
      }
      const result = attempt(next, roll, smallest);
      stuck = result.score < currentScore - EPS ? 0 : stuck + 1;
      if (result.score <= currentScore + EPS) [current, currentScore] = [next, result.score];
      if (result.score < best.score - EPS) best = result;
    }
  }
  return { lengths: lengthsOf(best.spots), total: best.total, oneByOne, tooBig };
}
