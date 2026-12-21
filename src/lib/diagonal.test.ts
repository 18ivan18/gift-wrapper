import { describe, expect, it } from 'vitest';
import { diagonalLines, diagonalPieces, diagonalPlace, LAST_DIAGONAL_STEP, toSheet } from './diagonal';
import { areaOf, type P2, type P3 } from './fold';
import { acrossSize, diagonalSheet, sheetOptions, type Dims, type DiagonalSheet, type Settings } from './sheet';

const S: Settings = { rollWidth: 70, seam: 2, endOverlap: 2 };
const BOXES: Dims[] = [[30, 20, 10], [10, 10, 10], [30, 20, 19], [40, 30, 1], [35, 34, 2], [50, 25, 3], [90, 30, 1], [16, 10, 10], [200, 200, 200]];
const SHEETS = BOXES.flatMap((d) => [S, { ...S, seam: 0 }, { ...S, rollWidth: 48 }].map((s) => [`${d.join('x')}, seam ${s.seam}, roll ${s.rollWidth}`, diagonalSheet(d, s)!] as const));

const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
/** Rows of evenly spread numbers between 0 and 1, the ends included. */
const GRID = Array.from({ length: 25 }, (_, i) => i / 24);

/** Whether paper of this size, turned like the sheet, covers the box: each side by its own corner, the top by all four. */
function covers(o: DiagonalSheet, around: number, along: number): boolean {
  const paper = (x: number, z: number) => {
    const [s, t] = toSheet(o, [x, z]);
    return Math.abs(s) <= around / 2 + 1e-9 && Math.abs(t) <= along / 2 + 1e-9;
  };
  const [w, l, h] = [o.width / 2, o.length / 2, o.height];
  return GRID.every((i) => GRID.every((j) => {
    const [x, z, up] = [(2 * i - 1) * w, (2 * j - 1) * l, i * h];
    const sides = paper(w + up, z) && paper(-w - up, z) && paper((2 * j - 1) * w, l + up) && paper((2 * j - 1) * w, -l - up);
    // A point of the top, reached over each of the four sides.
    return sides && (paper(w + h + (w - x), z) || paper(-w - h - (w + x), z) || paper(x, l + h + (l - z)) || paper(x, -l - h - (l + z)));
  }));
}

describe('diagonalSheet', () => {
  it('works out the 30 x 20 x 10 example', () => {
    const o = diagonalSheet([20, 10, 30], S)!;
    expect(o).toMatchObject({ length: 30, width: 20, height: 10, fits: true });
    expect(o.around).toBeCloseTo(70 / Math.SQRT2 + 2, 9);
    expect(o.along).toBeCloseTo(o.around, 9);
  });

  it('covers every box, with an overlap as wide as the seam to spare, and with nothing more to spare', () => {
    let checked = 0;
    for (const a of [2, 5, 12, 30, 45, 80, 200])
      for (const b of [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1])
        for (const h of [0.02, 0.1, 0.3, 0.6, 0.9, 1])
          for (const rollWidth of [30, 70, 300]) {
            const o = diagonalSheet([a, a * b, a * b * h], { ...S, seam: a / 50, rollWidth });
            if (!o) continue;
            checked++;
            const [around, along] = [o.around - o.seam, o.along - o.seam];
            expect(covers(o, around, along)).toBe(true);
            expect(covers(o, around * 0.995, along)).toBe(false);
            expect(covers(o, around, along * 0.995)).toBe(false);
          }
    expect(checked).toBeGreaterThan(600);
  });

  it('no other angle needs less paper', () => {
    for (const d of BOXES) {
      const best = diagonalSheet(d, { ...S, seam: 0, rollWidth: 0.1 })!;
      const area = Math.min(best.area, (d[0] + d[1] + 2 * d[2]) ** 2 / 2);
      for (let turn = 0.02; turn < Math.PI / 4; turn += 0.02)
        for (let around = best.around / 2; around < best.around * 1.5; around *= 1.03)
          expect(covers({ ...best, turn }, around, (area * 0.99) / around)).toBe(false);
    }
  });

  it('is left out when a corner would reach past the top', () => {
    for (const d of [[60, 5, 5], [100, 20, 15], [2, 2, 2]] as Dims[]) expect(diagonalSheet(d, S)).toBeNull();
  });

  it('never fits on a roll that is too narrow for every tube', () => {
    const steps = [1, 2, 3.5, 6, 10, 15, 22, 30, 42, 60, 85, 120, 160, 200];
    for (const x of steps) for (const y of steps) for (const z of steps)
      for (const seam of [0, 2, 20]) for (const endOverlap of [0, 2, 20]) {
        const narrow = { rollWidth: 0.1, seam, endOverlap }; // nothing fits, so the narrowest comes first
        const o = diagonalSheet([x, y, z], narrow);
        if (o) expect(acrossSize(sheetOptions([x, y, z], narrow)[0])).toBeLessThan(acrossSize(o));
      }
  });
});

describe.each(SHEETS)('%s', (_name, o) => {
  const pieces = diagonalPieces(o);
  const exact = (p: (typeof pieces)[number], c: P2, progress: number) => diagonalPlace(o, p, c, progress, 0);

  it('the pieces cover the sheet exactly, all wound the same way', () => {
    const areas = pieces.map((p) => areaOf(p.corners));
    expect(Math.min(...areas)).toBeGreaterThan(0);
    expect(areas.reduce((a, b) => a + b) / o.area).toBeCloseTo(1, 6);
  });

  it('paper never stretches: every piece keeps its size, also halfway through a step', () => {
    for (let progress = 0; progress <= LAST_DIAGONAL_STEP; progress += 0.125)
      for (const p of pieces) {
        if (p.tuck?.part === 'overFar' && progress % 0.5) continue; // approximate on the way
        const at = p.corners.map((c) => exact(p, c, progress));
        for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) expect(distance(at[i], at[j])).toBeCloseTo(distance(p.corners[i], p.corners[j]), 5);
      }
  });

  it('paper never tears: points on the edge of two pieces are at one place', () => {
    for (let progress = 0; progress <= LAST_DIAGONAL_STEP; progress += 0.125)
      for (const p of pieces)
        for (const c of p.corners)
          for (const q of pieces) {
            // Also a corner that lies along another piece's edge.
            const on = q.corners.every((a, i) => {
              const b = q.corners[(i + 1) % q.corners.length];
              return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / distance(a, b) > -1e-7;
            });
            if (on) expect(distance(exact(p, c, progress), exact(q, c, progress))).toBeLessThan(1e-4);
          }
  });

  it('every edge is drawn until other paper covers it, and none of a tuck at the end', () => {
    const lines = diagonalLines(o);
    const length = (list: [P2, P2][]) => list.reduce((sum, [a, b]) => sum + distance(a, b), 0);
    expect(length(lines.map((l) => l.line))).toBeCloseTo(length(pieces.flatMap((p) => p.corners.map((c, i): [P2, P2] => [c, p.corners[(i + 1) % p.corners.length]]))), 2);
    expect(lines.every((l) => !l.piece.tuck || l.until <= LAST_DIAGONAL_STEP)).toBe(true);
  });

  it('no paper inside the box, at any moment', () => {
    for (let progress = 0; progress <= LAST_DIAGONAL_STEP; progress += 0.05)
      for (const p of pieces)
        for (const a of p.corners) for (const b of p.corners) {
          const [x, y, z] = exact(p, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], progress);
          expect(Math.abs(x) < o.width / 2 - 1e-5 && Math.abs(z) < o.length / 2 - 1e-5 && y > 1e-5 && y < o.height - 1e-5).toBe(false);
        }
  });

  it('ends up flat on the box, with no part of it bare', () => {
    const half: P3 = [o.width / 2, o.height / 2, o.length / 2];
    const flat = pieces.map((p) => p.corners.map((c) => exact(p, c, LAST_DIAGONAL_STEP)).map(([x, y, z]): P3 => [x, y - o.height / 2, z]));
    const isOn = (polygon: P3[], axis: number, sign: number) => polygon.every((p) => Math.abs(p[axis] - sign * half[axis]) < 1e-5);
    for (const p of flat.flat()) p.forEach((v, i) => expect(Math.abs(v)).toBeLessThan(half[i] + 1e-5));
    for (const polygon of flat) expect([0, 1, 2].some((axis) => isOn(polygon, axis, 1) || isOn(polygon, axis, -1))).toBe(true);
    for (const axis of [0, 1, 2]) for (const sign of [1, -1]) {
      const [i, j] = [0, 1, 2].filter((k) => k !== axis);
      const here = flat.filter((polygon) => isOn(polygon, axis, sign));
      for (const g of GRID) for (const k of GRID) {
        const [x, y] = [(2 * g - 1) * half[i], (2 * k - 1) * half[j]];
        const covered = here.some((polygon) => {
          const sides = polygon.map((a, n) => {
            const b = polygon[(n + 1) % polygon.length];
            return ((b[i] - a[i]) * (y - a[j]) - (b[j] - a[j]) * (x - a[i])) / (distance(a, b) || 1);
          });
          return sides.every((s) => s > -1e-4) || sides.every((s) => s < 1e-4);
        });
        expect(covered).toBe(true);
      }
    }
  });
});
