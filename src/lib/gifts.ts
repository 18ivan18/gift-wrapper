// Several gifts wrapped from one roll: what each of them needs, and what to buy for all.
import { SHAPES, type Field, type Shape, type Sizes } from './form';
import { cm } from './format';
import { pack, type Layout } from './pack';
import { bowFor, RIBBON_COLORS, ribbonLength, ribbonStyles, type RibbonColor, type RibbonStyle } from './ribbon';
import { acrossSize, type Settings, type Sheet } from './sheet';
import type { Way } from './ways';

/** What each gift has of its own. */
export interface Gift {
  shape: Shape;
  sizes: Sizes;
  /** The id of the way to wrap it, when it is not the best one. */
  way: string | null;
  ribbon: RibbonStyle | null;
  ribbonColor: RibbonColor;
  /** How many there are of it. */
  count: number;
}

/** The gifts, and the roll they are all cut from. */
export interface GiftList {
  gifts: Gift[];
  /** Which one is shown, from 0. */
  shown: number;
  paper: Settings;
  /** The pattern's id. */
  pattern: string;
}

/** All pieces together. More would make the plan hard to read and the link too long to send. */
export const MAX_GIFTS = 40;

export const countOf = (gifts: Gift[]): number => gifts.reduce((sum, g) => sum + g.count, 0);

/** Such as "Box 30 × 20 × 10". */
export function nameOf({ shape, sizes }: Gift): string {
  const { noun, fields }: { noun: string; fields: readonly Field[] } = SHAPES[shape];
  return `${noun[0].toUpperCase()}${noun.slice(1)} ${fields.map((f) => cm(sizes[f as keyof Sizes])).join(' × ')}`;
}

export interface Choice {
  /** Best first. */
  ways: Way[];
  /** The one that was picked, or else the best. */
  way: Way;
  /** The one that was picked, or the first that suits the shape. */
  ribbon: RibbonStyle | null;
}

export function choiceOf({ shape, sizes, way, ribbon }: Gift, paper: Settings): Choice {
  const ways: Way[] = SHAPES[shape].ways({ ...sizes, ...paper });
  const styles = ribbonStyles(shape);
  return { ways, way: ways.find((w) => w.id === way) ?? ways[0], ribbon: ribbon && (styles.find((s) => s === ribbon) ?? styles[0]) };
}

/** Lays out the sheets of all gifts, each as often as there are gifts of it. The numbers in the layout are those of the sheets. */
export function layOutAll(sheets: Sheet[], counts: number[], rollWidth: number): Layout {
  const owners = sheets.flatMap((_, i) => Array<number>(counts[i]).fill(i));
  const { lengths, tooBig, ...rest } = pack(owners.map((i) => ({ across: acrossSize(sheets[i]), cut: sheets[i].cut })), rollWidth);
  return {
    ...rest,
    lengths: lengths.map((l) => ({ ...l, spots: l.spots.map((s) => ({ ...s, index: owners[s.index] })) })),
    tooBig: [...new Set(tooBig.map((i) => owners[i]))],
  };
}

export interface RibbonToBuy {
  color: string;
  name: string;
  /** Of the ribbon itself. */
  width: number;
  length: number;
}

/** The ribbon for all gifts by colour and width, in the order of the colours. */
export function ribbonsToBuy(gifts: Gift[], choices: Choice[]): RibbonToBuy[] {
  const all = RIBBON_COLORS.flatMap(({ id, name, color }) => {
    const byWidth = new Map<number, number>();
    gifts.forEach((gift, i) => {
      const { ribbon, way } = choices[i];
      if (!ribbon || gift.ribbonColor !== id) return;
      const { width } = bowFor(way.sheet);
      byWidth.set(width, (byWidth.get(width) ?? 0) + gift.count * ribbonLength(way.sheet, ribbon));
    });
    return [...byWidth].sort(([a], [b]) => a - b).map(([width, length]) => ({ name, color, width, length }));
  });
  return all;
}
