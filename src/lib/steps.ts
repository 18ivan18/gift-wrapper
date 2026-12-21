import { cm, cmUp } from './format';
import { STEP } from './fold';
import { ROLL_STEP } from './roll';
import type { BoxSheet, CylinderSheet } from './sheet';

export interface Step {
  title: string;
  text: string;
}

/** What to do with a box, in the order of STEP. */
export function boxSteps(o: BoxSheet): Step[] {
  const overlap = 2 * o.flap - o.height;
  const list: Record<keyof typeof STEP, Step> = {
    cut: { title: 'Cut', text: `Cut a ${cmUp(o.around)} × ${cmUp(o.along)} cm sheet and lay it print side down.` },
    centre: {
      title: 'Centre',
      text: `Put the box in the middle on its ${cmUp(o.length)} × ${cmUp(o.width)} cm face, with the ${cmUp(o.length)} cm side along the ${cmUp(o.along)} cm side of the sheet. ${cmUp(o.flap)} cm of paper should stick out past each end.`,
    },
    firstSide: { title: 'First side', text: 'Pull one side up and over the top. Crease it along the box edges and tape it down.' },
    secondSide: {
      title: 'Second side',
      text: `Bring the other side over${o.seam > 0 ? ` so it overlaps the first by ${cmUp(o.seam)} cm` : ' until the edges meet'}. Pull it tight and tape the seam.`,
    },
    tuck: { title: 'Tuck', text: 'At each end, push the two sides in flat against the box. The paper above and below folds into 45° triangles: crease them sharply.' },
    topFlap: { title: 'Top flap', text: 'Fold the top flap down over the end and crease it along the edge.' },
    bottomFlap: {
      title: 'Bottom flap',
      text: `Fold the bottom flap up and tape it. ${overlap >= 0.05 ? `It should overlap the top flap by ${cm(overlap)} cm.` : 'The flaps only just meet in the middle, so fold exactly or cover the spot with a sticker.'} Do the same at the other end.`,
    },
  };
  return (Object.keys(STEP) as (keyof typeof STEP)[]).map((k) => list[k]);
}

/** What to do with a cylinder, in the order of ROLL_STEP. */
export function cylinderSteps(o: CylinderSheet): Step[] {
  // 20 pleats drawn as 24 need no comment, 12 do.
  const drawnFiner = o.sides >= 1.5 * o.pleats;
  const list: Record<keyof typeof ROLL_STEP, Step> = {
    cut: { title: 'Cut', text: `Cut a ${cmUp(o.around)} × ${cmUp(o.along)} cm sheet and lay it print side down.` },
    place: {
      title: 'Place',
      text: `Lay the cylinder on its side along one ${cmUp(o.along)} cm edge, with ${cmUp(o.flap)} cm of paper sticking out past each end. Tape that edge to it.`,
    },
    roll: { title: 'Roll', text: 'Roll it up to the other edge, keeping the paper tight and the ends level.' },
    seam: { title: 'Seam', text: `${o.seam > 0 ? `The edges should overlap by ${cmUp(o.seam)} cm.` : 'The edges should just meet.'} Turn the seam up and tape it along its whole length.` },
    pleat: {
      title: 'Pleat',
      text: `At each end, start at the inner edge of the paper and press it towards the middle in small pleats, each over the last: about ${o.pleats}, one every ${cm((Math.PI * o.diameter) / o.pleats)} cm. Go around in the same direction and tape the last one.${drawnFiner ? ' The 3D view shows more of them, to look round.' : ''}`,
    },
    sticker: { title: 'Sticker', text: 'Cover the middle of each end with a round sticker or a circle of the same paper.' },
  };
  return (Object.keys(ROLL_STEP) as (keyof typeof ROLL_STEP)[]).map((k) => list[k]);
}
