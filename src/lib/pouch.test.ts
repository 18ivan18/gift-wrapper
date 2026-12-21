import { describe, expect, it } from 'vitest';
import type { P2, P3 } from './fold';
import { LAST_POUCH_STEP, POUCH_STEP, pouchFolder, pouchPieces, pouchPose, softForm } from './pouch';
import { boxFor, pouchSheet, type Dims } from './sheet';
import { softWays, suitsPouch } from './ways';

const SETTINGS = { rollWidth: 70, seam: 2, endOverlap: 2 };
const CASES = [
  ['sweater', pouchSheet([30, 25, 6], SETTINGS)],
  ['thin scarf', pouchSheet([30, 15, 2], SETTINGS)],
  ['plush toy', pouchSheet([30, 25, 20], SETTINGS)],
  ['ball', pouchSheet([20, 20, 20], SETTINGS)],
  ['no overlaps', pouchSheet([30, 25, 6], { ...SETTINGS, seam: 0, endOverlap: 0 })],
  ['smallest', pouchSheet([1, 1, 0.5], { ...SETTINGS, seam: 20, endOverlap: 20 })],
  ['biggest', pouchSheet([200, 200, 100], SETTINGS)],
  ['long and thin', pouchSheet([200, 5, 5], SETTINGS)],
] as const;

const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
const shoelace = (c: P2[]) => c.reduce((sum, [x, y], i) => sum + x * c[(i + 1) % c.length][1] - y * c[(i + 1) % c.length][0], 0) / 2;

it('works out the sweater example', () => {
  const o = pouchSheet([30, 25, 6], SETTINGS);
  expect(o).toMatchObject({ width: 33, length: 38, seam: 2, flap: 5, around: 68, along: 48, across: 'around', cut: 48, fits: true });
});

it('does not depend on the order of the sizes', () => expect(pouchSheet([6, 30, 25], SETTINGS)).toEqual(pouchSheet([30, 25, 6], SETTINGS)));

describe('softWays', () => {
  const ids = (size: Dims) => softWays(size, SETTINGS).map((w) => w.id);
  it('recommends a pouch for flat things and a box for thick ones', () => {
    expect(ids([30, 25, 6])).toEqual(['pouch', 'box']);
    expect(ids([30, 15, 2])).toEqual(['pouch', 'box']);
    expect(ids([30, 25, 20])).toEqual(['box', 'pouch']);
  });
  it('draws the line at a third of the width', () => {
    expect(suitsPouch([30, 24, 8])).toBe(true);
    expect(suitsPouch([30, 24, 8.1])).toBe(false);
  });
  it('suggests a box a little bigger than the gift, in whole centimetres', () => {
    expect(boxFor([30, 25, 6])).toEqual([31, 26, 7]);
    expect(boxFor([6.2, 30.5, 25])).toEqual([32, 26, 8]);
    const box = softWays([30, 25, 6], SETTINGS)[1];
    expect(box.first).toContain('a box of about 31 × 26 × 7 cm');
    expect(box.sheet).toMatchObject({ shape: 'box', length: 31, width: 26, height: 7 });
  });
});

describe.each(CASES)('%s', (_name, o) => {
  const all = pouchPieces(o);
  /** The biggest growth and shrinking of the edges and diagonals, in shares of their length. */
  const strain = (progress: number) => {
    const place = pouchFolder(o, progress, 0);
    let [longer, shorter] = [0, 0];
    for (const p of all) {
      const at = p.corners.map((c) => place(p, c));
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < i; j++) {
          const change = distance(at[i], at[j]) / distance(p.corners[i], p.corners[j]) - 1;
          longer = Math.max(longer, change);
          shorter = Math.max(shorter, -change);
        }
    }
    return [longer, shorter];
  };

  it('the pieces cover the sheet exactly, all wound the same way', () => {
    const areas = all.map((p) => shoelace(p.corners));
    expect(Math.min(...areas)).toBeGreaterThan(0);
    expect(areas.reduce((a, b) => a + b)).toBeCloseTo(o.area, 5);
  });

  it('paper never stretches while the empty pouch is folded, and hardly when it is filled', () => {
    for (let progress = 0; progress <= POUCH_STEP.bottom; progress += 0.25) expect(Math.max(...strain(progress))).toBeLessThan(1e-6);
    for (let progress = POUCH_STEP.bottom; progress <= LAST_POUCH_STEP; progress += 0.25) expect(strain(progress)[0]).toBeLessThan(0.05);
  });

  it('the empty pouch lies flat and has the size it should', () => {
    const place = pouchFolder(o, POUCH_STEP.bottom, 0);
    const at = all.flatMap((p) => p.corners.map((c) => place(p, c)));
    expect(Math.max(...at.map((p) => Math.abs(p[1])))).toBeLessThan(1e-6);
    expect(Math.max(...at.map((p) => Math.abs(p[0])))).toBeCloseTo(o.width / 2, 6);
    expect(Math.min(...at.map((p) => p[2]))).toBeCloseTo(-o.length / 2, 6);
  });

  it('paper never tears: pieces sharing a corner keep sharing it', () => {
    for (let progress = 0; progress <= LAST_POUCH_STEP; progress += 0.125) {
      const place = pouchFolder(o, progress, 0);
      const seen = new Map<string, P3>();
      for (const p of all)
        for (const c of p.corners) {
          const key = c.map((v) => (v + 0).toFixed(5)).join();
          const at = place(p, c);
          const before = seen.get(key);
          if (before) expect(distance(at, before)).toBeLessThan(1e-5);
          else seen.set(key, at);
        }
    }
  });

  it('folds both ends over onto the pouch', () => {
    const place = pouchFolder(o, LAST_POUCH_STEP, 0);
    const reach = (ends: number[]) => Math.max(...all.filter((p) => ends.includes(p.end)).flatMap((p) => p.corners.map((c) => Math.abs(place(p, c)[2]))));
    expect(reach([-1, 1])).toBeCloseTo(reach([0]), 6);
    expect(reach([0])).toBeGreaterThan(o.item[0] / 2);
  });

  it('the item fits, and does not cut through the paper on its way in', () => {
    const [length, width, thickness] = o.item;
    const points: P3[] = [];
    for (let i = 1; i < 12; i++) for (let j = 0; j < 32; j++) {
      const [a, b] = [(i / 12) * Math.PI, (j / 16) * Math.PI];
      points.push(softForm([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], [width, thickness, length]));
    }
    for (let progress = POUCH_STEP.bottom; progress <= LAST_POUCH_STEP; progress += 0.25) {
      const place = pouchFolder(o, progress, 0);
      const { y, z = 0 } = pouchPose(o, progress);
      const triangles = all.filter((p) => p.end === 0).flatMap((p) => {
        const [a, b, c, d] = p.corners.map((q) => place(p, q));
        return [{ up: p.column !== 'front', at: [a, b, c] }, { up: p.column !== 'front', at: [a, c, d] }];
      });
      for (const [px, py, pz] of points)
        for (const { up, at: [a, b, c] } of triangles) {
          const [x, h] = [px, pz + z];
          const whole = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
          if (Math.abs(whole) < 1e-9) continue;
          const v = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (h - a[2])) / whole;
          const w = ((b[0] - a[0]) * (h - a[2]) - (x - a[0]) * (b[2] - a[2])) / whole;
          if (v < 0 || w < 0 || v + w > 1) continue;
          const paper = a[1] + v * (b[1] - a[1]) + w * (c[1] - a[1]);
          if (up) expect(paper).toBeGreaterThan(py + y);
          else expect(paper).toBeLessThan(py + y);
        }
    }
  });
});
