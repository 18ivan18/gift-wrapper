import { describe, expect, it } from 'vitest';
import { BOTTLE_STEP, bottleFolder, bottleForm, bottlePieces, bottlePose, bottleRoll, innerForm, LAST_BOTTLE_STEP, tieLine, tieRing } from './bottle';
import type { P2, P3 } from './fold';
import { cornerRadius, rollPieces, rollPlace } from './roll';
import { bottleArea, bottleSheet, cylinderSheet } from './sheet';

const SETTINGS = { rollWidth: 70, seam: 2, endOverlap: 2 };
const CASES = [
  ['wine', bottleSheet(7.5, 30, SETTINGS)],
  ['short and wide', bottleSheet(14, 16, SETTINGS)],
  ['tall and thin', bottleSheet(4.5, 36, SETTINGS)],
  ['champagne', bottleSheet(9, 32, SETTINGS)],
  ['no overlaps', bottleSheet(7.5, 30, { ...SETTINGS, seam: 0, endOverlap: 0 })],
  ['widest and lowest', bottleSheet(40, 5, SETTINGS)],
  ['thinnest and tallest', bottleSheet(2, 150, SETTINGS)],
] as const;

const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
const shoelace = (c: P2[]) => c.reduce((sum, [x, y], i) => sum + x * c[(i + 1) % c.length][1] - y * c[(i + 1) % c.length][0], 0) / 2;

it('works out the wine bottle example', () => {
  const o = bottleSheet(7.5, 30, SETTINGS);
  expect(o.around).toBeCloseTo(7.5 * Math.PI + 2);
  expect(o).toMatchObject({ flap: 5.75, ruffle: 5, fits: true, across: 'along' });
  const { outline } = bottleForm(7.5, 30);
  expect(o.along).toBeCloseTo(5.75 + outline + 5);
  // Over the shoulder is longer than straight up, but shorter than up and then in.
  expect(outline).toBeGreaterThan(30.7);
  expect(outline).toBeLessThan(31.2);
  expect(bottleSheet(40, 100, SETTINGS).fits).toBe(false);
});

it('needs the same paper around and at the base as a cylinder', () => {
  const { around, flap, pleats, sides } = cylinderSheet(7.5, 30, SETTINGS);
  expect(bottleSheet(7.5, 30, SETTINGS)).toMatchObject({ around, flap, pleats, sides });
});

it('a bottle has less surface than a cylinder of its size', () => {
  expect(bottleArea(7.5, 30)).toBeLessThan(Math.PI * 7.5 * (30 + 3.75));
  expect(bottleArea(7.5, 30)).toBeGreaterThan(Math.PI * 7.5 * 20);
});

describe.each(CASES)('%s', (_name, o) => {
  const all = bottlePieces(o);
  const r = bottleRoll(o);
  const inner = innerForm(o);
  const moments = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => Math.min(to, from + i * by));

  /** Biggest stretch and biggest change of length of the edges and diagonals of all pieces. */
  const strain = (progress: number) => {
    const place = bottleFolder(o, progress, 0);
    let worst = 0;
    for (const p of all) {
      const at = p.corners.map((c) => place(p, c));
      for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++) worst = Math.max(worst, Math.abs(distance(at[i], at[j]) - distance(p.corners[i], p.corners[j])));
    }
    return worst;
  };

  it('the pieces cover the sheet exactly, all wound the same way', () => {
    const areas = all.map((p) => shoelace(p.corners));
    expect(Math.min(...areas)).toBeGreaterThan(0);
    expect(areas.reduce((a, b) => a + b)).toBeCloseTo(o.area, 6);
  });

  it('rolls and pleats exactly as a cylinder does', () => {
    for (const progress of [0, 1, 1.4, 2, 2.6, 3, 3.5, 4]) {
      const place = bottleFolder(o, progress);
      const { z } = bottlePose(o, progress);
      for (const p of rollPieces(r))
        for (const c of p.corners) {
          const [x, y, along] = rollPlace(r, p, c, progress);
          expect(distance(place(p, c), [x, y, along + z])).toBeLessThan(1e-9);
        }
    }
  });

  it('paper never stretches until it is gathered', () => {
    for (const progress of [0, 1, 1.5, 2, 2.4, 3, 4, 4.3, 5]) expect(strain(progress)).toBeLessThan(1e-6);
  });

  it('gathered paper keeps its width, and along the bottle it only gets shorter', () => {
    for (const progress of moments(BOTTLE_STEP.stand, LAST_BOTTLE_STEP, 0.1)) {
      const place = bottleFolder(o, progress, 0);
      for (const p of all.filter((p) => p.end === 0)) {
        const at = p.corners.map((c) => place(p, c));
        for (const [i, j] of [[0, 1], [2, 3]]) expect(distance(at[i], at[j])).toBeCloseTo(distance(p.corners[i], p.corners[j]), 6);
        for (const [i, j] of [[1, 2], [3, 0]]) {
          const flat = distance(p.corners[i], p.corners[j]);
          expect(distance(at[i], at[j]) / flat).toBeLessThan(1 + 1e-6);
          expect(distance(at[i], at[j]) / flat).toBeGreaterThan(0.55);
        }
      }
    }
  });

  it('paper never tears: pieces sharing a corner keep sharing it', () => {
    for (const progress of moments(0, LAST_BOTTLE_STEP, 0.13)) {
      const place = bottleFolder(o, progress, 0);
      const seen = new Map<string, P3>();
      for (const p of all)
        for (const c of p.corners) {
          const key = c.map((v) => (v + 0).toFixed(6)).join();
          const at = place(p, c);
          const before = seen.get(key);
          if (before) expect(distance(at, before)).toBeLessThan(1e-6);
          else seen.set(key, at);
        }
    }
  });

  it('paper stays outside the bottle, also between the corners of its pieces', () => {
    /** The bottle's radius at a height, at the edges between its flat sides. */
    const radiusAt = (h: number) => {
      const i = inner.side.findIndex(([top]) => top >= h - 1e-9);
      if (i < 0) return 0;
      if (i === 0) return inner.side[0][1];
      const [[h0, r0], [h1, r1]] = [inner.side[i - 1], inner.side[i]];
      return r0 + ((h - h0) / (h1 - h0)) * (r1 - r0);
    };
    for (const progress of moments(BOTTLE_STEP.pleat, LAST_BOTTLE_STEP, 0.1)) {
      const place = bottleFolder(o, progress, 0);
      const { x, y, z, tilt } = bottlePose(o, progress);
      let closest = Infinity;
      for (const p of all.filter((p) => p.end === 0)) {
        const at = p.corners.map((c) => place(p, c));
        const middle = [0, 1, 2].map((i) => at.reduce((sum, a) => sum + a[i], 0) / at.length);
        for (const [i, [px, py, pz]] of [...at, middle].entries()) {
          // The flat sides of the bottle are closer to its axis than the edges. The seam ends somewhere on one.
          const onSide = i === 4 || Math.abs(p.corners[i][0] - o.around / 2) < 1e-9;
          const flat = onSide ? Math.cos(Math.PI / o.sides) : 1;
          // Back to the bottle lying down, then its height and its distance from the axis.
          const up = (py - y) * Math.cos(tilt) + (pz - z) * Math.sin(tilt);
          const along = -(py - y) * Math.sin(tilt) + (pz - z) * Math.cos(tilt);
          closest = Math.min(closest, Math.hypot(px - x, up) - flat * radiusAt(r.length / 2 - along));
        }
      }
      expect(closest).toBeGreaterThan(-1e-6);
    }
  });

  it('stands on its base in the end, with the ruffle above the bottle and the string around the neck', () => {
    const place = bottleFolder(o, LAST_BOTTLE_STEP, 0);
    const { y } = bottlePose(o, LAST_BOTTLE_STEP);
    const base = y - r.length / 2;
    const at = all.flatMap((p) => p.corners.map((c) => ({ p, c, to: place(p, c) })));
    for (const { p, to } of at) {
      expect(to[1]).toBeGreaterThan(base - 1e-6);
      if (p.end === 1) expect(to[1]).toBeCloseTo(base, 6);
      expect(Math.hypot(to[0], to[2] - bottlePose(o, LAST_BOTTLE_STEP).z)).toBeLessThan(cornerRadius(o) * 1.02);
    }
    const edge = at.filter(({ c }) => Math.abs(c[1] + r.length / 2) < 1e-9);
    for (const { to } of edge) expect(to[1] - base).toBeGreaterThan(o.length);
    const tie = tieRing(o);
    expect(tie.height).toBeGreaterThan(o.length - inner.neck);
    expect(tie.height).toBeLessThan(o.length);
    expect(tie.radius).toBeLessThan(cornerRadius(o));
    expect(tieLine(o)).toBeLessThan(inner.outline);
  });
});
