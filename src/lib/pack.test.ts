import { describe, expect, it } from 'vitest';
import { pack, type Layout, type Piece } from './pack';

/** The same numbers every time, or a failure could not be repeated. */
function numbers(seed: number) {
  let n = seed;
  return (min: number, max: number) => {
    n = (n * 48271) % 2147483647;
    return min + (n / 2147483647) * (max - min);
  };
}
const sorted = (p: Piece) => [p.across, p.cut].sort((a, b) => a - b);

/** Whether spots can be cut apart with cuts from edge to edge only. */
function cuttable(spots: Layout['lengths'][number]['spots']): boolean {
  if (spots.length < 2) return true;
  for (const [at, size] of [['x', 'cut'], ['y', 'across']] as const)
    for (const line of spots.map((s) => s[at])) {
      const before = spots.filter((s) => s[at] + s[size] <= line + 1e-6);
      const after = spots.filter((s) => s[at] >= line - 1e-6);
      if (before.length && after.length && before.length + after.length === spots.length) return cuttable(before) && cuttable(after);
    }
  return false;
}

function check(pieces: Piece[], roll: number): Layout {
  const layout = pack(pieces, roll);
  const seen = [...layout.tooBig];
  for (const { cut, spots } of layout.lengths) {
    for (const s of spots) {
      seen.push(s.index);
      expect(Math.min(s.x, s.y)).toBeGreaterThanOrEqual(-1e-6);
      expect(s.x + s.cut).toBeLessThanOrEqual(cut + 1e-6);
      expect(s.y + s.across).toBeLessThanOrEqual(roll + 1e-6);
      // At least as big as asked for, and at most a millimetre bigger.
      sorted(s).forEach((side, i) => {
        expect(side).toBeGreaterThanOrEqual(sorted(pieces[s.index])[i] - 1e-6);
        expect(side).toBeLessThanOrEqual(sorted(pieces[s.index])[i] + 0.1 + 1e-6);
      });
    }
    spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => {
      const apart = a.x + a.cut <= b.x + 1e-6 || b.x + b.cut <= a.x + 1e-6 || a.y + a.across <= b.y + 1e-6 || b.y + b.across <= a.y + 1e-6;
      expect(apart).toBe(true);
    }));
    expect(cuttable(spots)).toBe(true);
  }
  expect(seen.sort((a, b) => a - b)).toEqual(pieces.map((_, i) => i));
  expect(layout.lengths.reduce((sum, l) => sum + l.cut, 0)).toBeCloseTo(layout.total, 6);
  expect(layout.total).toBeLessThanOrEqual(layout.oneByOne + 1e-6);
  return layout;
}

describe('pack', () => {
  it.each([1, 2, 3, 5, 8, 13, 30, 40])('places %i random pieces apart, on the roll, cuttable, and never longer than one after another', (count) => {
    const random = numbers(count);
    for (let i = 0; i < 15; i++) {
      const roll = i % 3 ? random(30, 100) : 70;
      const pieces = Array.from({ length: count }, (): Piece => {
        const [a, b] = [random(3, 110), random(3, 80)];
        // As a sheet on its own: the longer side across the roll if it fits.
        const [short, long] = [Math.min(a, b), Math.max(a, b)];
        return long <= roll ? { across: long, cut: short } : { across: short, cut: long };
      });
      const { tooBig } = check(pieces, roll);
      expect(tooBig).toEqual(pieces.flatMap((p, k) => (p.across > roll ? [k] : [])));
    }
  });

  it('puts pieces side by side', () => {
    const layout = check([{ across: 35, cut: 50 }, { across: 35, cut: 50 }, { across: 20, cut: 30 }, { across: 50, cut: 30 }], 70);
    expect(layout).toMatchObject({ total: 80, oneByOne: 160 });
    expect(layout.lengths).toHaveLength(2);
  });
  it('turns pieces when that is shorter', () => expect(check([{ across: 60, cut: 34 }, { across: 60, cut: 34 }], 70).total).toBe(60));
  it('finds the best for a few sheets cut from one piece of paper', () => {
    // 70 x 100: a strip of 25 all along it, and the other one cut into three.
    expect(check([{ across: 25, cut: 100 }, { across: 45, cut: 40 }, { across: 45, cut: 35 }, { across: 45, cut: 25 }], 70).total).toBe(100);
  });
  it('comes close to a roll cut up without any waste', () => {
    const random = numbers(7);
    for (let i = 0; i < 20; i++) {
      let pieces: Piece[] = [{ across: 70, cut: 120 }];
      while (pieces.length < 8) {
        const [p, ...rest] = pieces.sort((a, b) => b.across * b.cut - a.across * a.cut);
        const side = p.across > p.cut ? 'across' : 'cut';
        const at = Math.round(p[side] * random(0.3, 0.7));
        pieces = [...rest, { ...p, [side]: at }, { ...p, [side]: p[side] - at }];
      }
      expect(check(pieces.map((p) => (p.across <= 70 ? p : { across: p.cut, cut: p.across })), 70).total).toBeLessThanOrEqual(120 * 1.12);
    }
  });

  it('counts whole millimetres, or a row of pieces would come out longer than the total', () => {
    expect(check(Array(3).fill({ across: 60, cut: 40.01 }), 70).total).toBeCloseTo(120.3);
  });
  it('still places a piece that only just fits', () => {
    expect(check([{ across: 62.832, cut: 70 }, { across: 10, cut: 10 }], 62.84).tooBig).toEqual([]);
    expect(check([{ across: 70, cut: 70 }], 70).total).toBe(70);
  });
  it('reports what is too big and places the rest', () => {
    expect(check([{ across: 80, cut: 90 }, { across: 60, cut: 44 }], 70)).toMatchObject({ tooBig: [0], total: 44 });
    expect(check([{ across: 80, cut: 90 }], 70)).toEqual({ lengths: [], total: 0, oneByOne: 0, tooBig: [0] });
  });
  it('has nothing to do for no pieces', () => expect(pack([], 70)).toEqual({ lengths: [], total: 0, oneByOne: 0, tooBig: [] }));
  it('gives the same plan for the same gifts', () => {
    const pieces = Array.from({ length: 12 }, (_, i) => ({ across: 20 + 3 * i, cut: 15 + ((7 * i) % 11) }));
    expect(pack(pieces, 70)).toEqual(pack(pieces, 70));
  });
});
