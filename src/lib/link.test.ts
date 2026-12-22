import { describe, expect, it } from 'vitest';
import { FIELDS, PAPER_FIELDS, SHAPES, splitValues, START } from './form';
import { countOf, MAX_GIFTS, type Gift, type GiftList } from './gifts';
import { readLink, readList, writeLink, writeList, type Setup } from './link';
import { RIBBON_NAMES } from './ribbon';

const DEFAULT: Setup = { shape: 'box', values: START, pattern: 'stripes', way: null, ribbon: null, ribbonColor: 'gold' };

describe('writeLink', () => {
  it('is empty at the start', () => expect(writeLink(DEFAULT)).toBe(''));
  it('is short and readable', () => {
    expect(writeLink({ ...DEFAULT, shape: 'cylinder', values: { ...START, diameter: 5, length: 60.5, seam: 0 }, pattern: 'dots' })).toBe(
      '?shape=cylinder&diameter=5&height=60.5&seam=0&pattern=dots',
    );
    expect(writeLink({ ...DEFAULT, shape: 'bottle', values: { ...START, bottleDiameter: 9, bottleHeight: 24 } })).toBe('?shape=bottle&diameter=9&height=24');
    expect(writeLink({ ...DEFAULT, shape: 'soft', values: { ...START, softThickness: 4 }, way: 'box' })).toBe('?shape=soft&thickness=4&way=box');
    expect(writeLink({ ...DEFAULT, values: { ...START, x: 40 }, way: 'tube-20' })).toBe('?x=40&tube=20');
    expect(writeLink({ ...DEFAULT, ribbon: 'cross', ribbonColor: 'red' })).toBe('?ribbon=cross&ribboncolor=red');
    expect(writeLink({ ...DEFAULT, ribbon: 'band' })).toBe('?ribbon=band');
  });
  it('leaves out the sizes of other shapes', () => expect(writeLink({ ...DEFAULT, values: { ...START, diameter: 5 } })).toBe(''));
  it.each(Object.values(SHAPES))('has a different name for everything in a link for a $name', ({ fields }) => {
    const names = [...[...fields, ...PAPER_FIELDS].map((f) => FIELDS[f].param), 'shape', 'pattern', 'tube', 'way', 'ribbon', 'ribboncolor'];
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('readLink', () => {
  it('gives back what was written', () => {
    const setups: Setup[] = ([
      DEFAULT,
      { shape: 'box', values: { ...START, x: 33.3, y: 1, z: 200, rollWidth: 300, seam: 0, endOverlap: 20 }, pattern: 'kraft', way: 'tube-33.3' },
      { shape: 'cylinder', values: { ...START, diameter: 0.1 + 0.9, length: 7.25, rollWidth: 50 }, pattern: 'checks', way: null },
      { shape: 'box', values: { ...START, rollWidth: 60 }, pattern: 'stripes', way: 'diagonal' },
      { shape: 'soft', values: START, pattern: 'stripes', way: null },
      { shape: 'soft', values: { ...START, softLength: 40, softWidth: 12.5, softThickness: 9 }, pattern: 'dots', way: 'pouch' },
      { shape: 'soft', values: START, pattern: 'stripes', way: 'box' },
      { shape: 'bottle', values: START, pattern: 'stripes', way: null },
      { shape: 'bottle', values: { ...START, bottleDiameter: 6.5, bottleHeight: 32, seam: 1, endOverlap: 3 }, pattern: 'dots', way: null },
      { ribbon: 'band', ribbonColor: 'navy' },
      { shape: 'cylinder', ribbon: 'cross' },
      { shape: 'soft', way: 'box', ribbon: 'cross', ribbonColor: 'cream' },
      { shape: 'bottle', ribbon: 'neck', ribbonColor: 'red' },
    ] satisfies Partial<Setup>[]).map((setup) => ({ ...DEFAULT, ...setup }));
    for (const setup of setups) expect(readLink(writeLink(setup))).toEqual(setup);
  });

  it.each([
    ['nothing', ''],
    ['unknown names', '?shape=pyramid&pattern=__proto__&colour=red'],
    ['an inherited name', '?shape=constructor'],
    ['no numbers', '?x=abc&y=&z=NaN&roll=%20&seam=Infinity'],
    ['out of range', '?x=0&y=-5&z=201&roll=9&seam=20.1&end=1e9'],
    ['broken encoding', '?x=%E0%A4%A&%%%=1&&=='],
    ['a tube along no side', '?tube=17'],
    ['a way that is not one of a box', '?way=pouch'],
    ['a ribbon that does not suit a box', '?ribbon=neck&ribboncolor=red'],
    ['a colour without a ribbon', '?ribboncolor=red'],
    ['an unknown colour', '?ribboncolor=pink'],
  ])('falls back on %s', (_name, query) => expect(readLink(query)).toEqual(DEFAULT));

  it('keeps what is right next to what is wrong', () => {
    expect(readLink('?x=0&y=25&pattern=dots&shape=')).toEqual({ ...DEFAULT, values: { ...START, y: 25 }, pattern: 'dots' });
  });
  it('does not mix up the sizes of a cylinder and a bottle', () => {
    expect(readLink('?shape=cylinder&diameter=5').values).toEqual({ ...START, diameter: 5 });
    expect(readLink('?shape=bottle&diameter=5').values).toEqual({ ...START, bottleDiameter: 5 });
  });
  it('still reads old links to a way to wrap a box', () => {
    expect(readLink('?x=40&tube=20')).toEqual({ ...DEFAULT, values: { ...START, x: 40 }, way: 'tube-20' });
    expect(readLink('?tube=20.0').way).toBe('tube-20');
  });
  it('drops diagonal for a box that is too long for it', () => expect(readLink('?x=60&y=5&z=5&way=diagonal').way).toBeNull());
  it('ignores the way to wrap a box for a cylinder', () => expect(readLink('?shape=cylinder&tube=20').way).toBeNull());
});

describe('a list of gifts in a link', () => {
  const { sizes, paper } = splitValues(START);
  const BOX: Gift = { shape: 'box', sizes, way: null, ribbon: null, ribbonColor: 'gold', count: 1 };
  const LIST: GiftList = { gifts: [BOX], shown: 0, paper, pattern: 'stripes' };
  const MANY: GiftList = {
    gifts: [
      { ...BOX, ribbon: 'cross', ribbonColor: 'navy' },
      { ...BOX, sizes: { ...sizes, x: 33.3 }, way: 'tube-33.3', count: 2 },
      { ...BOX, shape: 'cylinder', sizes: { ...sizes, diameter: 5 }, ribbon: 'band', count: 3 },
      { ...BOX, shape: 'bottle', ribbon: 'neck', ribbonColor: 'red' },
      { ...BOX, shape: 'soft', way: 'box' },
      { ...BOX, way: 'diagonal' },
    ],
    shown: 2, paper: { ...paper, rollWidth: 60, seam: 0 }, pattern: 'dots',
  };

  it('is compact and readable, and gives back what was written', () => {
    const link = '?roll=60&seam=0&pattern=dots&gift=box_30x20x10_cross-navy&gift=box_33.3x20x10_tube-33.3_x2&gift=cylinder_5x12_band_x3&gift=bottle_7.5x30_neck-red&gift=soft_30x25x6_box&gift=box_30x20x10_diagonal&show=3';
    expect(writeList(MANY)).toBe(link);
    expect(readList(link)).toEqual(MANY);
  });
  it('is the simple link when there is one gift', () => {
    expect(writeList(LIST)).toBe('');
    for (const query of ['', '?shape=cylinder&diameter=5&height=60.5&seam=0&pattern=dots', '?x=40&tube=20', '?shape=soft&way=box&ribbon=cross&ribboncolor=red']) {
      const list = readList(query);
      expect(list).toMatchObject({ gifts: [{ count: 1 }], shown: 0 });
      expect(writeList(list)).toBe(query);
      expect(writeLink(readLink(query))).toBe(query);
    }
  });
  it('is a list for several of the same', () => {
    const two = { ...LIST, gifts: [{ ...BOX, count: 2 }] };
    expect(writeList(two)).toBe('?gift=box_30x20x10_x2');
    expect(readList('?gift=box_30x20x10_x2')).toEqual(two);
  });
  it.each(['?gift=', '?gift=pyramid_3x3', '?gift=constructor_1', '?gift=box_30x20', '?gift=box_0x20x10&gift=box_axbxc', '?gift=%E0%A4%A&show=7', '?gift=box_30x20x10&show=-1', '?gift=box_30x20x10_pouch_neck_x0_x-2_&show=x'])(
    'falls back to one gift on %s', (query) => expect(readList(query)).toEqual(LIST));
  it('leaves out gifts that make no sense and keeps the others', () => {
    expect(readList('?gift=box_30x20x900&gift=box_30x20x10&gift=cone_2x2&gift=cylinder_5x12&show=2').gifts.map((g) => g.shape)).toEqual(['box', 'cylinder']);
  });
  it('stops at the most gifts a list can have', () => {
    expect(countOf(readList('?gift=box_30x20x10_x999999999999').gifts)).toBe(MAX_GIFTS);
    const { gifts } = readList(`?${'gift=box_30x20x10_x3&'.repeat(30)}`);
    expect(countOf(gifts)).toBe(MAX_GIFTS);
    expect(gifts.at(-1)!.count).toBe(MAX_GIFTS % 3 || 3);
  });
  it('can tell a way to wrap from a ribbon', () => {
    const ways = Object.values(SHAPES).flatMap((s) => s.ways(START).map((w) => w.id));
    for (const way of ways) expect(Object.keys(RIBBON_NAMES)).not.toContain(way.split('-')[0]);
  });
});
