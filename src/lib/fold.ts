// The sheet as flat pieces between its fold lines, and where each point of a piece is in 3D.
// Sheet coordinates: s runs around the box, t along it, both from the middle of the sheet.
// World: x across the box, y up, z along it; the box stands on y = 0, centred. All in cm.
import type { Sheet } from './sheet';

export type P2 = [number, number];
export type P3 = [number, number, number];

export interface Piece {
  /** Corners in sheet coordinates, all pieces wound the same way. */
  corners: P2[];
}

/** Fold lines around the box: edge, top fold, bottom fold, bottom fold, top fold, edge. */
export function foldLines(o: Sheet): number[] {
  const wall = o.width / 2;
  const top = wall + o.height;
  return [-o.around / 2, -top, -wall, wall, top, o.around / 2];
}

export function pieces(o: Sheet): Piece[] {
  const s = foldLines(o);
  const t = [-o.along / 2, -o.length / 2, o.length / 2, o.along / 2];
  const out: Piece[] = [];
  for (let c = 0; c < 5; c++)
    for (let r = 0; r < 3; r++)
      out.push({ corners: [[s[c], t[r]], [s[c + 1], t[r]], [s[c + 1], t[r + 1]], [s[c], t[r + 1]]] });
  return out;
}

export function place(_o: Sheet, _piece: Piece, [s, t]: P2, _progress: number): P3 {
  return [s, 0, t];
}
