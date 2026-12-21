import { describe, expect, it } from 'vitest';
import type { P2, P3 } from './fold';
import { apothem, cornerRadius, LAST_ROLL_STEP, pose, ROLL_STEP, rollPieces, rollPlace } from './roll';
import { cylinderArea, cylinderSheet, pleatCount } from './sheet';

const SETTINGS = { rollWidth: 70, seam: 2, endOverlap: 2 };
const CASES = [
  ['candle', cylinderSheet(8, 12, SETTINGS)],
  ['flat tin', cylinderSheet(20, 5, SETTINGS)],
  ['poster tube', cylinderSheet(5, 60, SETTINGS)],
  ['very thin, flap at its limit', cylinderSheet(1, 10, SETTINGS)],
  ['fewest sides', cylinderSheet(3, 8, SETTINGS)],
  ['wide box of biscuits', cylinderSheet(31, 9, SETTINGS)],
  ['most pleats', cylinderSheet(200, 40, SETTINGS)],
  ['no overlaps', cylinderSheet(8, 12, { ...SETTINGS, seam: 0, endOverlap: 0 })],
] as const;

const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
const shoelace = (c: P2[]) => c.reduce((sum, [x, y], i) => sum + x * c[(i + 1) % c.length][1] - y * c[(i + 1) % c.length][0], 0) / 2;

it('works out the 8 x 12 example', () => {
  const o = cylinderSheet(8, 12, SETTINGS);
  expect(o.around).toBeCloseTo(8 * Math.PI + 2);
  expect(o).toMatchObject({ along: 24, flap: 6, across: 'around', cut: 24, fits: true });
  expect(cylinderArea(8, 12)).toBeCloseTo(128 * Math.PI);
  expect(cylinderSheet(60, 100, SETTINGS).fits).toBe(false);
});

describe('pleatCount', () => {
  it('keeps pleats between 1 and 1.5 cm on everyday sizes', () => {
    for (let d = 3; d <= 40; d += 0.1) {
      expect((Math.PI * d) / pleatCount(d)).toBeGreaterThanOrEqual(1);
      expect((Math.PI * d) / pleatCount(d)).toBeLessThanOrEqual(1.5);
    }
  });
  it('is even and stays within its limits', () => {
    expect([1, 5, 8, 20, 200].map(pleatCount)).toEqual([6, 12, 20, 48, 96]);
    for (let d = 1; d <= 200; d += 0.7) expect(pleatCount(d) % 2).toBe(0);
  });
  it('draws thin tubes with more sides than pleats, so they look round', () => {
    expect(cylinderSheet(5, 60, SETTINGS)).toMatchObject({ pleats: 12, sides: 24 });
    expect(cylinderSheet(20, 5, SETTINGS)).toMatchObject({ pleats: 48, sides: 48 });
  });
});

describe.each(CASES)('%s', (_name, o) => {
  const all = rollPieces(o);

  it('the pieces cover the sheet exactly, all wound the same way', () => {
    const areas = all.map((p) => shoelace(p.corners));
    expect(Math.min(...areas)).toBeGreaterThan(0);
    expect(areas.reduce((a, b) => a + b)).toBeCloseTo(o.area, 6);
  });

  it('paper never stretches at a finished step, nor at any moment of the rolling', () => {
    for (const step of [0, 1, 1.13, 1.5, 1.77, 2, 2.4, 3, 4, 5])
      for (const p of all) {
        const at = p.corners.map((c) => rollPlace(o, p, c, step, 0));
        for (let i = 0; i < at.length; i++)
          for (let j = 0; j < i; j++) expect(Math.abs(distance(at[i], at[j]) - distance(p.corners[i], p.corners[j]))).toBeLessThan(1e-6);
      }
  });

  it('paper stretches only a little while the pleats go down', () => {
    let worst = 0;
    for (let progress = ROLL_STEP.seam; progress <= ROLL_STEP.pleat; progress += 0.05)
      for (const p of all) {
        const at = p.corners.map((c) => rollPlace(o, p, c, progress, 0));
        for (let i = 0; i < at.length; i++)
          for (let j = 0; j < i; j++) worst = Math.max(worst, Math.abs(distance(at[i], at[j]) - distance(p.corners[i], p.corners[j])));
      }
    expect(worst).toBeLessThan(o.flap * 0.15);
  });

  it('paper never tears: pieces sharing a corner keep sharing it', () => {
    for (let progress = 0; progress <= LAST_ROLL_STEP; progress += 0.13) {
      const seen = new Map<string, P3>();
      for (const p of all)
        for (const c of p.corners) {
          const key = c.map((v) => (v + 0).toFixed(6)).join();
          const at = rollPlace(o, p, c, progress, 0);
          const before = seen.get(key);
          if (before) expect(distance(at, before)).toBeLessThan(1e-6);
          else seen.set(key, at);
        }
    }
  });

  it('it stays on the table, the paper never cuts through the cylinder, and the tube closes', () => {
    for (let progress = ROLL_STEP.place; progress <= ROLL_STEP.seam; progress += 0.03) {
      const { x, y } = pose(o, progress);
      for (const p of all)
        for (const c of p.corners) {
          const at = rollPlace(o, p, c, progress, 0);
          expect(at[1]).toBeGreaterThan(-1e-6);
          expect(Math.hypot(at[0] - x, at[1] - y)).toBeGreaterThan(apothem(o) - 1e-6);
        }
    }
    const { x, y } = pose(o, ROLL_STEP.seam);
    expect(x).toBeCloseTo(0, 6);
    for (const p of all)
      for (const c of p.corners) {
        const at = rollPlace(o, p, c, ROLL_STEP.seam, 0);
        expect(Math.hypot(at[0] - x, at[1] - y)).toBeLessThan(cornerRadius(o) + 1e-6);
      }
  });

  it('the ends close: all flaps lie flat within the round end, and the visible parts leave no hole', () => {
    const { x, y } = pose(o, LAST_ROLL_STEP);
    for (const end of [-1, 1]) {
      const flaps = all.filter((p) => p.end === end);
      for (const p of flaps)
        for (const c of p.corners) {
          const at = rollPlace(o, p, c, LAST_ROLL_STEP, 0);
          expect(at[2]).toBeCloseTo((end * o.length) / 2, 6);
          expect(Math.hypot(at[0] - x, at[1] - y)).toBeLessThan(cornerRadius(o) + 1e-6);
        }
      // One triangle per side, each from a side to the exact middle, together the whole end.
      const faces = flaps.filter((p) => p.part === 'face' && p.side < o.sides);
      expect(faces).toHaveLength(o.sides);
      const middle = faces.map((p) => p.corners.map((c) => rollPlace(o, p, c, LAST_ROLL_STEP, 0)));
      for (const corners of middle) expect(corners.some((at) => Math.hypot(at[0] - x, at[1] - y) < 1e-6)).toBe(true);
      const covered = faces.reduce((sum, p) => sum + shoelace(p.corners), 0);
      expect(covered).toBeCloseTo((o.sides * apothem(o) * 2 * apothem(o) * Math.tan(Math.PI / o.sides)) / 2, 6);
    }
  });
});
