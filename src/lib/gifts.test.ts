import { describe, expect, it } from 'vitest';
import { splitValues, START } from './form';
import { choiceOf, countOf, layOutAll, nameOf, ribbonsToBuy, type Gift } from './gifts';
import { ribbonLength } from './ribbon';

const { sizes, paper } = splitValues(START);
const BOX: Gift = { shape: 'box', sizes, way: null, ribbon: null, ribbonColor: 'gold', count: 1 };
const CANDLE: Gift = { ...BOX, shape: 'cylinder', sizes: { ...sizes, diameter: 6, length: 10.5 }, count: 3 };
const plan = (gifts: Gift[], roll = 70) => {
  const choices = gifts.map((g) => choiceOf(g, { ...paper, rollWidth: roll }));
  return { choices, layout: layOutAll(choices.map((c) => c.way.sheet), gifts.map((g) => g.count), roll) };
};

describe('gifts', () => {
  it('have short names', () => {
    expect(nameOf(BOX)).toBe('Box 30 × 20 × 10');
    expect(nameOf(CANDLE)).toBe('Cylinder 6 × 10.5');
    expect(nameOf({ ...BOX, shape: 'bottle' })).toBe('Bottle 7.5 × 30');
    expect(nameOf({ ...BOX, shape: 'soft' })).toBe('Soft gift 30 × 25 × 6');
  });
  it('are counted with all of the same', () => expect(countOf([BOX, CANDLE])).toBe(4));
  it('take the best way, unless another one was picked', () => {
    expect(choiceOf(BOX, paper).way.id).toBe('tube-30');
    expect(choiceOf({ ...BOX, way: 'diagonal' }, paper).way.id).toBe('diagonal');
    expect(choiceOf({ ...BOX, way: 'pouch' }, paper).way.id).toBe('tube-30');
  });
  it('get a ribbon that suits their shape', () => expect(choiceOf({ ...BOX, shape: 'bottle', ribbon: 'cross' }, paper).ribbon).toBe('neck'));

  it('are laid out once each, under their own number', () => {
    const { lengths, tooBig, total, oneByOne } = plan([BOX, CANDLE]).layout;
    expect(lengths.flatMap((l) => l.spots.map((s) => s.index)).sort()).toEqual([0, 1, 1, 1]);
    expect(tooBig).toEqual([]);
    expect(total).toBeLessThan(oneByOne);
  });
  it('are named once when all of the same are too big', () => {
    const huge: Gift = { ...BOX, sizes: { ...sizes, x: 90, y: 80, z: 70 }, count: 3 };
    expect(plan([BOX, huge]).layout).toMatchObject({ tooBig: [1], total: 44 });
  });

  it('add up their ribbon by colour and width', () => {
    const gifts: Gift[] = [
      { ...BOX, ribbon: 'cross', count: 2 },
      { ...CANDLE, ribbon: 'band', ribbonColor: 'red' },
      { ...CANDLE, ribbon: 'band', count: 1 },
      { ...BOX, ribbon: 'band' },
      BOX,
    ];
    const { choices } = plan(gifts);
    const [box, candle] = [choices[0].way.sheet, choices[1].way.sheet];
    expect(ribbonsToBuy(gifts, choices).map(({ name, width, length }) => [name, width, length])).toEqual([
      ['Gold', 1, ribbonLength(candle, 'band')],
      ['Gold', 2.5, 2 * ribbonLength(box, 'cross') + ribbonLength(box, 'band')],
      ['Red', 1, 3 * ribbonLength(candle, 'band')],
    ]);
  });
});
