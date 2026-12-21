// What the form asks for: every size with its limits and starting value, and which sizes each shape has.
// The page and the links (link.ts) are both made from these tables.
import type { Sheet } from './sheet';

/** `param` is the name in a link. Links leave out starting values, so changing `param` or `start` changes what old links mean. */
export const FIELDS = {
  x: { label: 'x', param: 'x', start: 30, min: 1, max: 200 },
  y: { label: 'y', param: 'y', start: 20, min: 1, max: 200 },
  z: { label: 'z', param: 'z', start: 10, min: 1, max: 200 },
  diameter: { label: 'Diameter', param: 'diameter', start: 8, min: 1, max: 200 },
  length: { label: 'Height', param: 'height', start: 12, min: 1, max: 200 },
  rollWidth: { label: 'Roll width', param: 'roll', start: 70, min: 10, max: 300 },
  seam: { label: 'Seam overlap', param: 'seam', start: 2, min: 0, max: 20 },
  endOverlap: { label: 'End overlap', param: 'end', start: 2, min: 0, max: 20 },
} as const;
export type Field = keyof typeof FIELDS;
export type Values = Record<Field, number>;

/** The first one is what the page starts with. */
export const SHAPES = {
  box: { name: 'Box', fields: ['x', 'y', 'z'] },
  cylinder: { name: 'Cylinder', fields: ['diameter', 'length'] },
} as const satisfies Record<Sheet['shape'], { name: string; fields: readonly Field[] }>;
export type Shape = keyof typeof SHAPES;

export const PAPER_FIELDS = ['rollWidth', 'seam', 'endOverlap'] as const satisfies readonly Field[];

/** One entry per field. */
export const perField = <T>(get: (field: Field) => T) =>
  Object.fromEntries((Object.keys(FIELDS) as Field[]).map((f) => [f, get(f)])) as Record<Field, T>;

export const START: Values = perField((f) => FIELDS[f].start);

export function isValid(field: Field, raw: string): boolean {
  const n = Number(raw);
  return raw.trim() !== '' && n >= FIELDS[field].min && n <= FIELDS[field].max;
}
