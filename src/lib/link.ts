// The gift and its paper as a link, such as ?shape=cylinder&diameter=5&height=60&pattern=dots.
// Only what differs from the start is written, and whatever does not make sense is read as the start.
// Several gifts are a list, such as ?roll=60&gift=box_30x20x10&gift=cylinder_8x12_band-red_x3, on the same paper.
import { FIELDS, isValid, PAPER_FIELDS, SHAPES, splitValues, START, type Field, type Shape, type Values } from './form';
import { countOf, MAX_GIFTS, type Gift, type GiftList } from './gifts';
import { PATTERNS } from './patterns';
import { RIBBON_COLORS, ribbonStyles, type RibbonColor, type RibbonStyle } from './ribbon';
import { TUBE } from './ways';

export interface Setup {
  shape: Shape;
  values: Values;
  /** The pattern's id. */
  pattern: string;
  /** The id of the way to wrap it, when it is not the best one. */
  way: string | null;
  /** Its style, or none. The colour only matters with one. */
  ribbon: RibbonStyle | null;
  ribbonColor: RibbonColor;
}

const SHAPE_IDS = Object.keys(SHAPES) as Shape[];
const PATTERN_IDS = PATTERNS.map((p) => p.id);
const COLOR_IDS = RIBBON_COLORS.map((c) => c.id);

/** The sizes that matter for a shape. The other shapes' sizes stay out of the link. */
const fieldsOf = (shape: Shape): Field[] => [...SHAPES[shape].fields, ...PAPER_FIELDS];
/** One of a list of names; the first is the start. */
const oneOf = <T extends string>(raw: string | null, ids: readonly T[]): T => ids.find((id) => id === raw) ?? ids[0];

export function readLink(query: string): Setup {
  const params = new URLSearchParams(query);
  const shape = oneOf(params.get('shape'), SHAPE_IDS);
  const values = { ...START };
  for (const field of fieldsOf(shape)) {
    const raw = params.get(FIELDS[field].param) ?? '';
    if (isValid(field, raw)) values[field] = Number(raw);
  }
  const tube = params.get('tube');
  const id = tube ? TUBE + Number(tube) : params.get('way');
  const way = SHAPES[shape].ways(values).find((w) => w.id === id)?.id ?? null;
  const ribbon = ribbonStyles(shape).find((style) => style === params.get('ribbon')) ?? null;
  const ribbonColor = oneOf(ribbon && params.get('ribboncolor'), COLOR_IDS);
  return { shape, values, pattern: oneOf(params.get('pattern'), PATTERN_IDS), way, ribbon, ribbonColor };
}

/** The query string, with its question mark, or nothing when all is as at the start. */
export function writeLink({ shape, values, pattern, way, ribbon, ribbonColor }: Setup): string {
  const params = new URLSearchParams();
  if (shape !== SHAPE_IDS[0]) params.set('shape', shape);
  for (const field of fieldsOf(shape)) if (values[field] !== START[field]) params.set(FIELDS[field].param, String(values[field]));
  if (pattern !== PATTERN_IDS[0]) params.set('pattern', pattern);
  // The tubes of a box have a shorter form of their own, ?tube=20.
  if (way?.startsWith(TUBE)) params.set('tube', way.slice(TUBE.length));
  else if (way !== null) params.set('way', way);
  if (ribbon) params.set('ribbon', ribbon);
  if (ribbon && ribbonColor !== COLOR_IDS[0]) params.set('ribboncolor', ribbonColor);
  const query = params.toString();
  return query && `?${query}`;
}

/** One gift of a list: shape, sizes, then what applies of the way to wrap it, the ribbon and how many there are. */
function writeGift({ shape, sizes, way, ribbon, ribbonColor, count }: Gift): string {
  const fields: readonly (keyof typeof sizes)[] = SHAPES[shape].fields;
  const color = ribbonColor === COLOR_IDS[0] ? '' : `-${ribbonColor}`;
  return [shape, fields.map((f) => sizes[f]).join('x'), way, ribbon && ribbon + color, count > 1 && `x${count}`].filter(Boolean).join('_');
}

/** Null when its shape or a size makes no sense: a gift that was never on the list would make the total wrong. */
function readGift(text: string, paper: Values): Gift | null {
  const [name, size = '', ...rest] = text.split('_');
  const shape = SHAPE_IDS.find((s) => s === name);
  if (!shape) return null;
  const fields: readonly Field[] = SHAPES[shape].fields;
  const typed = size.split('x');
  if (typed.length !== fields.length || !fields.every((f, i) => isValid(f, typed[i]))) return null;
  const values: Values = { ...paper, ...Object.fromEntries(fields.map((f, i) => [f, Number(typed[i])])) };
  const way = SHAPES[shape].ways(values).find((w) => rest.includes(w.id))?.id ?? null;
  const ribbon = ribbonStyles(shape).find((style) => rest.some((r) => r.split('-')[0] === style)) ?? null;
  const ribbonColor = oneOf(ribbon && (rest.find((r) => r.startsWith(`${ribbon}-`))?.split('-')[1] ?? null), COLOR_IDS);
  const count = Number(rest.find((r) => /^x\d+$/.test(r))?.slice(1) ?? 1);
  return { shape, sizes: splitValues(values).sizes, way, ribbon, ribbonColor, count: Math.max(1, count) };
}

/** Reads links to one gift and to several. What is past the most gifts a list can have is left out. */
export function readList(query: string): GiftList {
  const params = new URLSearchParams(query);
  // The paper and the pattern are written the same way in both.
  const { values, pattern, ...one } = readLink(query);
  const { sizes, paper } = splitValues(values);
  const gifts: Gift[] = [];
  for (const text of params.getAll('gift')) {
    const room = MAX_GIFTS - countOf(gifts);
    const gift = room > 0 && readGift(text, { ...START, ...paper });
    if (gift) gifts.push({ ...gift, count: Math.min(room, gift.count) });
  }
  if (!gifts.length) gifts.push({ ...one, sizes, count: 1 });
  const shown = Number(params.get('show')) - 1;
  return { gifts, shown: gifts[shown] ? shown : 0, paper, pattern };
}

/** One gift gives the same link as it always did. */
export function writeList({ gifts, shown, paper, pattern }: GiftList): string {
  if (countOf(gifts) === 1) return writeLink({ ...gifts[0], values: { ...gifts[0].sizes, ...paper }, pattern });
  const params = new URLSearchParams(writeLink({ shape: SHAPE_IDS[0], values: { ...START, ...paper }, pattern, way: null, ribbon: null, ribbonColor: COLOR_IDS[0] }));
  for (const gift of gifts) params.append('gift', writeGift(gift));
  if (shown) params.set('show', String(shown + 1));
  return `?${params}`;
}
