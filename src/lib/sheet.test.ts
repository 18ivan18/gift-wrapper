import { describe, expect, it } from 'vitest';
import { acrossSize, boxArea, flapDepth, sheetOptions, type Dims, type Settings } from './sheet';

const S: Settings = { rollWidth: 70, seam: 2, endOverlap: 2 };

describe('sheetOptions', () => {
  it('works out the 30 x 20 x 10 example', () => {
    const [best, ...rest] = sheetOptions([30, 20, 10], S);
    expect(best).toMatchObject({ length: 30, around: 62, along: 44, area: 2728, across: 'around', cut: 44, fits: true });
    expect(rest.find((o) => o.length === 20)).toMatchObject({ around: 82, along: 34, cut: 82 });
    expect(boxArea([30, 20, 10])).toBe(2200);
  });

  it('does not depend on the order of the sides', () => {
    const orders: Dims[] = [[30, 20, 10], [10, 30, 20], [20, 10, 30]];
    for (const d of orders) expect(sheetOptions(d, S)[0]).toMatchObject({ around: 62, along: 44 });
  });

  it('turns the sheet when the roll is too narrow for the short cut', () => {
    expect(sheetOptions([30, 20, 10], { ...S, rollWidth: 50 })[0]).toMatchObject({ across: 'along', cut: 62, fits: true });
  });

  it('says when nothing fits, and offers the sheet needing the narrowest roll', () => {
    const options = sheetOptions([90, 80, 70], S);
    expect(options.every((o) => !o.fits)).toBe(true);
    expect(acrossSize(options[0])).toBe(Math.min(...options.map(acrossSize)));
  });

  it('gives a cube one option', () => {
    expect(sheetOptions([10, 10, 10], S)).toHaveLength(1);
  });

  it('always has more paper than box', () => {
    for (const d of [[30, 20, 10], [10, 10, 10], [40, 30, 1], [60, 5, 5]] as Dims[])
      for (const o of sheetOptions(d, S)) expect(o.area).toBeGreaterThan(boxArea(d));
  });
});

describe('flapDepth', () => {
  it('reaches past the middle by the overlap', () => expect(flapDepth(20, 10, 2)).toBe(7));
  it('stops at the far edge of a thin box', () => expect(flapDepth(30, 1, 2)).toBe(1));
  it('stops where the 45° folds of a square end meet', () => expect(flapDepth(10, 10, 2)).toBe(5));
});
