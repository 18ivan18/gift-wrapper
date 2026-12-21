// The gift and its paper as a link, such as ?shape=cylinder&diameter=5&height=60&pattern=dots.
// Only what differs from the start is written, and whatever does not make sense is read as the start.
import { FIELDS, isValid, PAPER_FIELDS, SHAPES, START, type Field, type Shape, type Values } from './form';
import { PATTERNS } from './patterns';
import { TUBE } from './ways';

export interface Setup {
  shape: Shape;
  values: Values;
  /** The pattern's id. */
  pattern: string;
  /** The id of the way to wrap it, when it is not the best one. */
  way: string | null;
}

const SHAPE_IDS = Object.keys(SHAPES) as Shape[];
const PATTERN_IDS = PATTERNS.map((p) => p.id);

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
  return { shape, values, pattern: oneOf(params.get('pattern'), PATTERN_IDS), way };
}

/** The query string, with its question mark, or nothing when all is as at the start. */
export function writeLink({ shape, values, pattern, way }: Setup): string {
  const params = new URLSearchParams();
  if (shape !== SHAPE_IDS[0]) params.set('shape', shape);
  for (const field of fieldsOf(shape)) if (values[field] !== START[field]) params.set(FIELDS[field].param, String(values[field]));
  if (pattern !== PATTERN_IDS[0]) params.set('pattern', pattern);
  // The tubes of a box have a shorter form of their own, ?tube=20.
  if (way?.startsWith(TUBE)) params.set('tube', way.slice(TUBE.length));
  else if (way !== null) params.set('way', way);
  const query = params.toString();
  return query && `?${query}`;
}
