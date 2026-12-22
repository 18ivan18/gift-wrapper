import { describe, expect, it } from 'vitest';
import { FROM_ICON, startQuery } from './app';
import { readList } from './link';

describe('startQuery', () => {
  const last = () => '?shape=bottle';
  it('brings back the last gifts when opened from the icon', () => expect(startQuery(FROM_ICON, last)).toBe('?shape=bottle'));
  it('starts as usual when there are none yet', () => expect(startQuery(FROM_ICON, () => null)).toBe(''));
  it.each(['', '?x=40', '?gift=box_30x20x10_x2', '?app&x=40'])('leaves the link %j alone', (query) => expect(startQuery(query, last)).toBe(query));
  it('uses a query that means nothing to a gift', () => expect(readList(FROM_ICON)).toEqual(readList('')));
});
