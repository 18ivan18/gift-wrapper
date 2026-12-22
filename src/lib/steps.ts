import { BOTTLE_STEP } from './bottle';
import { DIAGONAL_STEP } from './diagonal';
import { cm, cmUp } from './format';
import { STEP } from './fold';
import { POUCH_STEP } from './pouch';
import { bowFor, ribbonLength, type RibbonStyle } from './ribbon';
import { ROLL_STEP } from './roll';
import type { BottleSheet, BoxSheet, CylinderSheet, DiagonalSheet, PouchSheet, Sheet } from './sheet';

export interface Step {
  title: string;
  text: string;
  /** How long it plays, in seconds, if not as long as most. */
  seconds?: number;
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

/** What to do with a box lying turned on its sheet, in the order of DIAGONAL_STEP. */
export function diagonalSteps(o: DiagonalSheet): Step[] {
  const square = o.turn > Math.PI / 4 - 1e-9;
  const list: Record<keyof typeof DIAGONAL_STEP, Step> = {
    cut: cutStep(o),
    place: {
      title: 'Place',
      text: `Put the box in the middle on its ${cmUp(o.length)} × ${cmUp(o.width)} cm face and turn it ${square ? '45°, so that each side faces a corner of the sheet.' : `until its diagonal, from corner to corner, runs along the ${cmUp(o.along)} cm side of the sheet.`}`,
    },
    first: { title: 'First corner', text: `Take the corner of the paper beside one ${cmUp(o.length)} cm side, pull it up and over the box and hold it down with a bit of tape. Crease the edges.` },
    second: {
      title: 'Second corner',
      text: 'Go to the next side. Where it meets the first one, fold the loose paper in flat against the box, so that the new fold runs straight up the edge of the box. Then bring this corner up and over the top.',
    },
    third: { title: 'Third corner', text: 'Do the same on the opposite side: tuck in the loose paper, pull the corner up tight and fold it over the top.' },
    last: {
      title: 'Last corner',
      text: `Tuck in the loose paper on both sides, bring the last corner over and tape it down. ${o.seam > 0 ? `Its edges should overlap the others by about ${cm(o.seam)} cm.` : 'The edges only just meet, so fold exactly or cover the gaps with tape.'}`,
    },
  };
  return (Object.keys(DIAGONAL_STEP) as (keyof typeof DIAGONAL_STEP)[]).map((k) => list[k]);
}

type RoundSheet = CylinderSheet | BottleSheet;

const cutStep = (o: Sheet): Step => ({ title: 'Cut', text: `Cut a ${cmUp(o.around)} × ${cmUp(o.along)} cm sheet and lay it print side down.` });

const roundSeam = (o: RoundSheet): Step => ({
  title: 'Seam',
  text: `${o.seam > 0 ? `The edges should overlap by ${cmUp(o.seam)} cm.` : 'The edges should just meet.'} Turn the seam up and tape it along its whole length.`,
});

const roundPleat = (o: RoundSheet, where: string): Step => ({
  title: 'Pleat',
  // 20 pleats drawn as 24 need no comment, 12 do.
  text: `${where}, start at the inner edge of the paper and press it towards the middle in small pleats, each over the last: about ${o.pleats}, one every ${cm((Math.PI * o.diameter) / o.pleats)} cm. Go around in the same direction and tape the last one.${o.sides >= 1.5 * o.pleats ? ' The 3D view shows more of them, to look round.' : ''}`,
});

/** What to do with a cylinder, in the order of ROLL_STEP. */
export function cylinderSteps(o: CylinderSheet): Step[] {
  const list: Record<keyof typeof ROLL_STEP, Step> = {
    cut: cutStep(o),
    place: {
      title: 'Place',
      text: `Lay the cylinder on its side along one ${cmUp(o.along)} cm edge, with ${cmUp(o.flap)} cm of paper sticking out past each end. Tape that edge to it.`,
    },
    roll: { title: 'Roll', text: 'Roll it up to the other edge, keeping the paper tight and the ends level.' },
    seam: roundSeam(o),
    pleat: roundPleat(o, 'At each end'),
    sticker: { title: 'Sticker', text: 'Cover the middle of each end with a round sticker or a circle of the same paper.' },
  };
  return (Object.keys(ROLL_STEP) as (keyof typeof ROLL_STEP)[]).map((k) => list[k]);
}

/** What to do with a bottle, in the order of BOTTLE_STEP. */
export function bottleSteps(o: BottleSheet): Step[] {
  const list: Record<keyof typeof BOTTLE_STEP, Step> = {
    cut: cutStep(o),
    place: {
      title: 'Place',
      text: `Lay the bottle on its side along one ${cmUp(o.along)} cm edge, with ${cmUp(o.flap)} cm of paper sticking out past its base. The rest, about ${cm(o.along - o.flap - o.length)} cm, goes past its top. Tape that edge to the bottle.`,
    },
    roll: { title: 'Roll', text: 'Roll it up to the other edge, keeping the paper tight around the body and level at the base.' },
    seam: roundSeam(o),
    pleat: roundPleat(o, 'At the base'),
    stand: { title: 'Stand', text: 'Stand the bottle up on its closed base. The paper is now an open tube around the neck.' },
    gather: { title: 'Gather', text: 'Press the paper in over the shoulder with both hands and gather it around the neck in small, even folds.' },
    tie: { title: 'Tie', text: 'Tie a ribbon or string tightly around the neck, just above the shoulder. Then pull the paper above it open into a loose ruffle.' },
  };
  return (Object.keys(BOTTLE_STEP) as (keyof typeof BOTTLE_STEP)[]).map((k) => list[k]);
}

/** What to do with a pouch, in the order of POUCH_STEP. */
export function pouchSteps(o: PouchSheet): Step[] {
  const [, wide, thick] = o.item;
  const list: Record<keyof typeof POUCH_STEP, Step> = {
    cut: cutStep(o),
    firstSide: { title: 'First side', text: `Fold one ${cmUp(o.along)} cm edge over by ${cmUp((o.width + o.seam) / 2)} cm and crease it.` },
    secondSide: {
      title: 'Second side',
      text: `Fold the opposite edge over by just as much${o.seam > 0 ? `, so it overlaps the first by ${cmUp(o.seam)} cm` : ', until the edges meet'}. Tape the seam along its whole length. You now have a flat tube, ${cm(o.width)} cm wide.`,
    },
    bottom: { title: 'Bottom', text: `Fold one open end over by ${cmUp(o.flap)} cm, all layers together. Crease it and tape it down.` },
    fill: { title: 'Fill', text: `Open the other end and slide the gift in, its ${cm(wide)} cm side first, down to the bottom. The pouch has room for its ${cm(thick)} cm of thickness.` },
    close: { title: 'Close', text: `Press the opening flat, fold it over by ${cmUp(o.flap)} cm and tape it. Turn the pouch over: the smooth side is the front.` },
  };
  return (Object.keys(POUCH_STEP) as (keyof typeof POUCH_STEP)[]).map((k) => list[k]);
}

/** The steps of the paper and then those of the ribbon. On a bottle the ribbon is tied instead of the string. */
export function ribbonSteps(o: Sheet, style: RibbonStyle, paper: Step[]): Step[] {
  const { width, tail } = bowFor(o);
  const cut = `Cut ${ribbonLength(o, style)} cm of ribbon, about ${cm(width)} cm wide.`;
  const shades = 'The picture shows its two halves in a light and a dark shade, so that you can tell them apart.';
  const seconds = 3.2;
  const tie: Step[] = [
    { title: 'Cross over', seconds, text: 'Cross the two ends: the light one goes over the dark one.' },
    { title: 'Tuck under', seconds, text: `Bring the light end around the back and push it under the crossing${style === 'cross' ? ', below both ribbons,' : ''} towards you. Pull both ends tight. This is a half knot${style === 'neck' ? ', and it holds the paper: now pull the paper above it open into a loose ruffle.' : '; a finger on it keeps it tight.'}` },
    { title: 'First loop', seconds, text: 'Fold the dark end into a loop and pinch it at the knot. Its tail stays on the left.' },
    { title: 'Wrap around', seconds, text: 'Take the light end up from the front, over the bottom of the loop and down behind it.' },
    { title: 'Pull through', seconds: 4, text: 'There is now a small gap under the light ribbon, between the loop and the knot. Push the middle of the light end through it from behind, so that it comes out at the front as a second loop. Pull both loops sideways until the bow is tight.' },
    { title: 'Trim', seconds, text: `Even out the loops and lay both tails to the front. Cut each to about ${Math.round(tail)} cm, with a small notch.` },
  ];
  if (style === 'neck')
    return [...paper.slice(0, -1), { title: 'Ribbon', seconds, text: `${cut} Put its middle behind the neck, just above the shoulder, and bring both ends to the front. ${shades}` }, ...tie];
  if (style === 'band')
    return [...paper, { title: 'Ribbon', seconds, text: `${cut} Put the gift down on the middle of it, and bring both ends up around the middle of the gift to the top. A bit of tape underneath keeps it from slipping. ${shades}` }, ...tie];
  // The first way around is the longer one.
  const round = o.shape === 'cylinder';
  const ends = round && o.length >= o.diameter;
  return [...paper,
    { title: 'Ribbon', seconds, text: `${cut} Lay its middle across the middle of the top${round ? '' : ', the long way,'} and bring both ends down ${ends ? 'over the two round ends' : round ? 'around the sides' : 'the two sides'}. ${shades}` },
    { title: 'Turn', seconds: 4, text: `Tip the gift up. Cross the two ends under the middle and give them a quarter turn, so that they run the other way. Pull them tight, set the gift down and bring them up ${ends ? 'around the sides' : round ? 'over its two round ends' : 'the other two sides'} to the top.` },
    ...tie,
  ];
}
