import { describe, expect, it } from 'vitest';
import type { P2, P3 } from './fold';
import { bowAllowance, bowFor, hull, ribbonLength, ribbonPath, ribbonStyles, strandLength, strands, type RibbonStyle } from './ribbon';
import { bottleSheet, cylinderSheet, diagonalSheet, pouchSheet, sheetOptions, type Dims, type Sheet } from './sheet';
import { wrap } from './wrap';

const SETTINGS = { rollWidth: 70, seam: 2, endOverlap: 2 };
const box = (size: Dims) => sheetOptions(size, SETTINGS)[0];
const CASES: [string, Sheet][] = [
  ['box', box([30, 20, 10])],
  ['box along its shortest side', sheetOptions([30, 20, 10], SETTINGS).find((o) => o.length === 10)!],
  ['shirt box', box([38, 28, 5])],
  ['cube', box([10, 10, 10])],
  ['tiny box', box([1, 1, 1])],
  ['huge box', box([200, 200, 200])],
  ['diagonal box', diagonalSheet([30, 20, 10], SETTINGS)!],
  ['candle', cylinderSheet(5, 20, SETTINGS)],
  ['tin', cylinderSheet(20, 5, SETTINGS)],
  ['pole', cylinderSheet(3, 100, SETTINGS)],
  ['wine bottle', bottleSheet(7.5, 30, SETTINGS)],
  ['flat bottle', bottleSheet(40, 5, SETTINGS)],
  ['sweater', pouchSheet([30, 25, 6], SETTINGS)],
  ['thin scarf', pouchSheet([30, 15, 2], SETTINGS)],
];
const ALL = CASES.flatMap(([name, o]) => ribbonStyles(o.shape).map((style): [string, Sheet, RibbonStyle] => [`${name}, ${style}`, o, style]));

const paperOf = (o: Sheet): P3[][] => {
  const w = wrap(o);
  return w.parts.map((p) => p.corners.map((c) => p.at(c, w.steps.length - 1)));
};

describe('the length', () => {
  it('goes once around a box each way for a cross', () => {
    expect(ribbonPath(box([30, 20, 10]), 'cross')).toBe(2 * (20 + 10) + 2 * (30 + 10));
    expect(ribbonPath(diagonalSheet([30, 20, 10], SETTINGS)!, 'cross')).toBe(140);
    expect(ribbonPath(cylinderSheet(5, 20, SETTINGS), 'cross')).toBeCloseTo(Math.PI * 5 + 2 * (20 + 5));
    expect(ribbonPath(pouchSheet([30, 25, 6], SETTINGS), 'cross')).toBe(2 * 33 + 2 * 38);
  });
  it('goes the shorter way for a band', () => {
    for (const o of sheetOptions([30, 20, 10], SETTINGS)) expect(ribbonPath(o, 'band')).toBe(2 * (Math.min(o.width, o.length) + o.height));
  });
  it('adds the bow and rounds up to 5 cm', () => {
    const o = box([30, 20, 10]);
    expect(bowAllowance(o)).toBeCloseTo(4 * 0.6 * Math.sqrt(600) + 14 * 2.5);
    expect(ribbonLength(o, 'cross')).toBe(235); // 140 + 93.8
    expect(ribbonLength(bottleSheet(7.5, 30, SETTINGS), 'neck') % 5).toBe(0);
  });
  it('keeps the bow within what can be tied', () => {
    expect(bowFor(box([1, 1, 1])).span).toBe(5);
    expect(bowFor(box([200, 200, 200])).span).toBe(30);
  });
});

it('finds the outline of points that are almost on one line', () => {
  const noisy: P2[] = [[0, 0], [10, 0], [10 - 1e-13, 3], [10 + 1e-12, 5], [10, 10], [0, 10], [5, 5]];
  const corners = hull(noisy).map((p) => p.join());
  for (const corner of ['0,0', '10,0', '10,10', '0,10']) expect(corners).toContain(corner);
});

describe.each(ALL)('%s', (_name, o, style) => {
  const paper = paperOf(o);
  const view = wrap(o, style);
  const { ribbon, steps } = view;

  it('is long enough for the bow that is drawn', () => {
    // The drawn paper and stickers are a little thicker than real ones, which shows around something long or wide.
    expect(Math.max(...ribbon!.ends.needed)).toBeLessThan(ribbon!.ends.length + 0.06 * Math.max(...view.size));
    expect(ribbonLength(o, style)).toBeGreaterThanOrEqual(ribbonPath(o, style) + bowAllowance(o) - 1e-6);
  });

  it('is drawn as long as calculated', () => {
    if (o.shape === 'bottle') return;
    const drawn = strands(o, style, paper).reduce((sum, { strand }) => sum + strandLength(strand), 0);
    // The layers of paper and the gaps between them add a little, more so around something thin and long.
    const size = Math.max(...view.size);
    expect(Math.abs(drawn - ribbonPath(o, style))).toBeLessThan(0.01 * ribbonPath(o, style) + 0.05 * size);
  });

  it('stays outside the gift', () => {
    if (o.shape === 'bottle') return;
    for (const { axis, strand } of strands(o, style, paper)) {
      const outline = [...strand[0], ...strand[1].slice(1, -1).reverse()];
      // Every place where the paper crosses the middle lies inside the convex ribbon.
      let furthestOut = -Infinity;
      const other = axis === 0 ? 2 : 0;
      for (const corners of paper) corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length];
        if (a[other] * b[other] > 0 || a[other] === b[other]) return;
        const k = a[other] / (a[other] - b[other]);
        const p: P2 = [a[axis] + k * (b[axis] - a[axis]), a[1] + k * (b[1] - a[1])];
        for (let j = 0; j < outline.length; j++) {
          const [c, d] = [outline[j], outline[(j + 1) % outline.length]];
          const length = Math.hypot(d[0] - c[0], d[1] - c[1]);
          if (length < 1e-6) continue;
          furthestOut = Math.max(furthestOut, ((d[0] - c[0]) * (p[1] - c[1]) - (d[1] - c[1]) * (p[0] - c[0])) / length);
        }
      });
      expect(furthestOut).toBeLessThan(0);
    }
  });

  it('goes on after the paper, one step at a time', () => {
    const start = steps.length - 1 - { cross: 8, band: 7, neck: 7 }[style];
    expect(new Set(steps.map((s) => s.title)).size).toBe(steps.length);
    expect(ribbon!.mesh(start).points).toEqual([]);
    for (let p = start + 0.25; p < steps.length; p += 0.25) {
      const { points, kinds } = ribbon!.mesh(p);
      expect(points.length).toBe(3 * kinds.length);
      expect(points.length).toBeGreaterThan(0);
      expect(points.flat().every(Number.isFinite)).toBe(true);
    }
    expect(ribbon!.tip(steps.length - 1)).toBeCloseTo(0);
    expect(ribbon!.close(steps.length - 1)).toBeCloseTo(0);
    expect(ribbon!.paper(steps.length - 1)).toBe(steps.length - 1 - (style === 'neck' ? 6 : style === 'cross' ? 8 : 7));
  });

  it('moves without jumps, and keeps its length while it is tied', () => {
    const { span, ends } = ribbon!;
    const apart = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const STEP = 0.01;
    let before = ends.at(steps.length - 7);
    for (let p = steps.length - 7 + STEP; p < steps.length - 1; p += STEP) {
      const now = ends.at(p);
      now.forEach((end, i) => {
        expect(Math.max(...end.map((q, j) => apart(q, before[i][j])))).toBeLessThan(0.3 * span);
        // Rows cut corners, so it can only look a little shorter.
        const drawn = end.slice(1).reduce((sum, q, j) => sum + apart(q, end[j]), 0);
        expect(drawn / ends.length).toBeGreaterThan(0.93);
        expect(drawn / ends.length).toBeLessThan(1.001);
      });
      before = now;
    }
  });
});

it('changes nothing without a ribbon', () => {
  for (const [, o] of CASES) expect(wrap(o).ribbon).toBeUndefined();
});

/** Of the ring around the neck: the loose ends are further out. */
const bottleRadius = (o: Sheet) => ribbonPath(o, 'neck') / (2 * Math.PI);

it('keeps the ribbon outside the neck of a bottle, all around', () => {
  const o = bottleSheet(7.5, 30, SETTINGS);
  const w = wrap(o, 'neck');
  const { points: all } = w.ribbon!.mesh(6.999); // the ring is almost closed and there is no knot yet
  const points = all.filter((p) => Math.hypot(p[0], p[2]) < 1.1 * bottleRadius(o));
  const paper = paperOf(o).flat();
  const [low, high] = [Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))];
  expect(high - low).toBeCloseTo(bowFor(o).width);
  const radius = (p: P3) => Math.hypot(p[0], p[2]);
  const under = paper.filter((p) => p[1] > low && p[1] < high);
  expect(under.length).toBeGreaterThan(0);
  expect(Math.max(...under.map(radius))).toBeLessThan(Math.max(...points.map(radius)));
  expect((2 * Math.PI * Math.min(...points.map(radius))) / ribbonPath(o, 'neck')).toBeCloseTo(1, 1);
});
