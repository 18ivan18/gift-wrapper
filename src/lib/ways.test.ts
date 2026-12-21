import { describe, expect, it } from 'vitest';
import type { Dims } from './sheet';
import { boxWays } from './ways';

const ways = (size: Dims, rollWidth: number) => boxWays(size, { rollWidth, seam: 2, endOverlap: 2 });

describe('diagonal as a way to wrap a box', () => {
  it('comes after the tubes, and says what it saves', () => {
    const all = ways([30, 20, 10], 60);
    expect(all.map((w) => w.id)).toEqual(['tube-30', 'tube-20', 'tube-10', 'diagonal']);
    expect(all[3].note).toBe('Uses 10.5 cm less roll than the best way, but is harder to fold.');
  });
  it('says when it saves paper but not roll, or nothing', () => {
    expect(ways([30, 20, 10], 70).at(-1)!.note).toBe('Uses 76 cm² less paper than the best way, but 7.5 cm more roll, and is harder to fold.');
    expect(ways([10, 10, 10], 70).at(-1)!.note).toBe('Harder to fold, and saves no paper on this box.');
  });
  it('promises nothing when it does not fit the roll', () => expect(ways([30, 20, 10], 50).at(-1)).toMatchObject({ sheet: { fits: false }, note: 'Harder to fold.' }));
  it('is not offered for a long, thin box', () => expect(ways([60, 5, 5], 70).some((w) => w.id === 'diagonal')).toBe(false));
});
