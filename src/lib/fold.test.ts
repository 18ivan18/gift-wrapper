import { describe, expect, it } from 'vitest';
import { LAST_STEP, pieces, place, STEP, type P2, type P3 } from './fold';
import { sheetOptions, type Dims, type BoxSheet } from './sheet';

const SETTINGS = { rollWidth: 70, seam: 2, endOverlap: 2 };
const BOXES: Dims[] = [[30, 20, 10], [10, 10, 10], [30, 20, 19], [40, 30, 1], [60, 5, 5]];
const SHEETS = BOXES.flatMap((d) => sheetOptions(d, SETTINGS).map((o) => [`${d.join('x')} along ${o.length}`, o] as const));

const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
const shoelace = (c: P2[]) => c.reduce((sum, [x, y], i) => sum + x * c[(i + 1) % c.length][1] - y * c[(i + 1) % c.length][0], 0) / 2;

describe.each(SHEETS)('%s', (_name, o: BoxSheet) => {
  it('the pieces cover the sheet exactly, all wound the same way', () => {
    const areas = pieces(o).map((p) => shoelace(p.corners));
    expect(Math.min(...areas)).toBeGreaterThan(0);
    expect(areas.reduce((a, b) => a + b)).toBeCloseTo(o.area, 6);
  });

  it('paper never stretches: every piece keeps its size at every finished step', () => {
    for (let step = 0; step <= LAST_STEP; step++)
      for (const p of pieces(o)) {
        const at = p.corners.map((c) => place(o, p, c, step, 0));
        for (let i = 0; i < at.length; i++)
          for (let j = 0; j < i; j++) expect(distance(at[i], at[j])).toBeCloseTo(distance(p.corners[i], p.corners[j]), 6);
      }
  });

  it('paper never tears: pieces sharing a corner keep sharing it', () => {
    for (let progress = 0; progress <= LAST_STEP; progress += 0.25) {
      const seen = new Map<string, P3>();
      for (const p of pieces(o))
        for (const c of p.corners) {
          const key = c.map((v) => v.toFixed(6)).join();
          const at = place(o, p, c, progress, 0);
          const before = seen.get(key);
          if (before) expect(distance(at, before)).toBeLessThan(1e-6);
          else seen.set(key, at);
        }
    }
  });

  it('the tube never cuts through the box and closes around it', () => {
    const inside = ([x, y]: P3) => Math.abs(x) < o.width / 2 - 1e-6 && y > 1e-6 && y < o.height - 1e-6;
    for (let progress = STEP.centre; progress <= STEP.secondSide; progress += 0.05)
      for (const p of pieces(o)) for (const c of p.corners) expect(inside(place(o, p, c, progress, 0))).toBe(false);
    for (const p of pieces(o))
      for (const c of p.corners) {
        const [x, y] = place(o, p, c, STEP.secondSide, 0);
        const onSide = Math.abs(Math.abs(x) - o.width / 2) < 1e-6 || Math.abs(y) < 1e-6 || Math.abs(y - o.height) < 1e-6;
        expect(onSide).toBe(true);
      }
  });

  it('the ends close: every flap lies flat on the end face and no hole is left', () => {
    const flat = pieces(o).filter((p) => p.end === 1).map((p) => p.corners.map((c) => place(o, p, c, LAST_STEP, 0)));
    for (const [x, y, z] of flat.flat()) {
      expect(z).toBeCloseTo(o.length / 2, 6);
      expect(Math.abs(x)).toBeLessThan(o.width / 2 + 1e-6);
      expect(y).toBeGreaterThan(-1e-6);
      expect(y).toBeLessThan(o.height + 1e-6);
    }
    const covers = (polygon: P3[], x: number, y: number) => {
      const sides = polygon.map(([ax, ay], i) => {
        const [bx, by] = polygon[(i + 1) % polygon.length];
        return (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      });
      return sides.every((v) => v >= -1e-9) || sides.every((v) => v <= 1e-9);
    };
    for (let i = 0.5; i < 24; i++)
      for (let j = 0.5; j < 24; j++) {
        const x = (i / 24 - 0.5) * o.width;
        const y = (j / 24) * o.height;
        expect(flat.some((polygon) => covers(polygon, x, y))).toBe(true);
      }
  });
});
