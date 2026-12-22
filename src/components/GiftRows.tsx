// The list of gifts: pick the one to show, change how many there are of it, or take it off.
import { useEffect, useRef } from 'react';
import { cmUp } from '../lib/format';
import { nameOf, type Choice, type Gift } from '../lib/gifts';

interface Props {
  gifts: (Gift & { id: number })[];
  choices: Choice[];
  shown: number;
  /** No more gifts can be added. */
  full: boolean;
  onShow: (index: number) => void;
  onCount: (index: number, count: number) => void;
}

export default function GiftRows({ gifts, choices, shown, full, onShow, onCount }: Props) {
  const list = useRef<HTMLUListElement>(null);
  // A long list scrolls on its own. Moves only the list, not the page.
  useEffect(() => {
    const box = list.current;
    const row = box?.children[shown] as HTMLElement | undefined;
    if (!box || !row) return;
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + row.offsetHeight - box.clientHeight;
  }, [gifts[shown].id]); // not its place, or taking another gift off would move the list away from there

  return (
    <ul className="gifts" ref={list}>
      {gifts.map((gift, i) => {
        const { sheet } = choices[i].way;
        const name = nameOf(gift);
        return (
          <li key={gift.id}>
            <button type="button" className="gift" aria-pressed={i === shown} onClick={() => onShow(i)}>
              <i>{i + 1}</i>
              <span><b>{name}</b> <small className={sheet.fits ? undefined : 'warn'}>{sheet.fits ? `${cmUp(sheet.around)} × ${cmUp(sheet.along)} cm` : 'Too big for this roll'}</small></span>
            </button>
            <button type="button" className="gift-count" aria-label={gift.count > 1 ? `One less of gift ${i + 1}, ${name}` : `Remove gift ${i + 1}, ${name}`}
              onClick={() => onCount(i, gift.count - 1)}>{gift.count > 1 ? '−' : '×'}</button>
            <output aria-label={`Number of gift ${i + 1}`}>{gift.count}</output>
            <button type="button" className="gift-count" aria-label={`One more of gift ${i + 1}, ${name}`} disabled={full} onClick={() => onCount(i, gift.count + 1)}>+</button>
          </li>
        );
      })}
    </ul>
  );
}
