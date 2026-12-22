// All sheets on one roll, to scale: the roll cut into lengths, and the pieces on each of them.
// Not one long drawing, as ten metres of roll would be a thin line on a phone.
import type { CSSProperties } from 'react';
import { cmUp } from '../lib/format';
import { nameOf, type Choice, type Gift } from '../lib/gifts';
import type { Layout } from '../lib/pack';

interface Props {
  layout: Layout;
  gifts: Gift[];
  choices: Choice[];
  shown: number;
  rollWidth: number;
  onShow: (index: number) => void;
}

export default function RollPlan({ layout: { lengths }, gifts, choices, shown, rollWidth, onShow }: Props) {
  const share = (n: number, of: number) => `${(100 * n) / of}%`;
  return (
    <ol className="lengths" style={{ '--columns': Math.min(4, Math.max(2, lengths.length)) } as CSSProperties}>
      {lengths.map(({ cut, spots }, n) => (
        <li key={n}>
          <span>{cmUp(cut)} cm of roll</span>
          <div className="length" style={{ aspectRatio: `${rollWidth} / ${cut}` }}>
            {spots.map((s, i) => {
              const { sheet } = choices[s.index].way;
              const size = `${cmUp(sheet.around)} × ${cmUp(sheet.along)}`;
              // The rows of the list do the same, so the keyboard does not have to pass through all of these.
              return (
                <button key={i} type="button" className="piece" tabIndex={-1} aria-pressed={s.index === shown} onClick={() => onShow(s.index)}
                  aria-label={`Gift ${s.index + 1}, ${nameOf(gifts[s.index])}: ${size} cm`}
                  style={{ left: share(s.y, rollWidth), top: share(s.x, cut), width: share(s.across, rollWidth), height: share(s.cut, cut) }}>
                  <b>{s.index + 1}</b><span>{size}</span><span className="piece-name">{nameOf(gifts[s.index])}</span>
                </button>
              );
            })}
          </div>
        </li>
      ))}
    </ol>
  );
}
