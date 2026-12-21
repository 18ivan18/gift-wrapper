import { cmUp } from './format';
import { STEP } from './fold';
import type { Sheet } from './sheet';

export interface Step {
  title: string;
  text: string;
}

/** What to do, in the order of STEP. */
export function steps(o: Sheet): Step[] {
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
  };
  return (Object.keys(STEP) as (keyof typeof STEP)[]).map((k) => list[k]);
}
