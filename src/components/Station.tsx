import { useEffect, useMemo, useRef, useState } from 'react';
import { keepLast, startQuery } from '../lib/app';
import { FIELDS, isValid, PAPER_FIELDS, perField, SHAPES, START, type Field, type Shape } from '../lib/form';
import { cmUp } from '../lib/format';
import { choiceOf, countOf, layOutAll, MAX_GIFTS, nameOf, ribbonsToBuy, type Gift } from '../lib/gifts';
import { readList, writeList } from '../lib/link';
import { PATTERNS } from '../lib/patterns';
import { RIBBON_COLORS, RIBBON_NAMES, ribbonLength, ribbonStyles, type RibbonStyle } from '../lib/ribbon';
import { acrossSize } from '../lib/sheet';
import { TUBE } from '../lib/ways';
import { wrap } from '../lib/wrap';
import CopyLink from './CopyLink';
import CutPlan from './CutPlan';
import GiftRows from './GiftRows';
import RollPlan from './RollPlan';
import Scene from './Scene';
import Steps from './Steps';

/** Long enough to skip the numbers in between while typing; browsers also limit how often the address may change. */
const LINK_DELAY = 400;

const isPaper = (field: Field) => PAPER_FIELDS.some((f) => f === field);

export default function Station() {
  const [start] = useState(() => readList(startQuery(location.search)));
  /** Gifts have an id of their own, as their place on the list changes. */
  const nextId = useRef(start.gifts.length);
  const [gifts, setGifts] = useState(() => start.gifts.map((g, id) => ({ ...g, id })));
  const [picked, setPicked] = useState(start.shown);
  const [paper, setPaper] = useState(start.paper);
  const shown = Math.min(picked, gifts.length - 1);
  const gift = gifts[shown];
  const { shape } = gift;
  // What is typed; the gift and the paper keep the last values that made sense, so a half-typed number does not break the scene.
  const [text, setText] = useState(() => perField((f) => String({ ...gift.sizes, ...paper }[f])));
  /** How far it is folded, and which gift and kind of folding that is: another one starts from the flat sheet. */
  const [folded, setFolded] = useState({ kind: '', progress: 0 });
  const [pattern, setPattern] = useState(() => PATTERNS.find((p) => p.id === start.pattern)!);

  const total = countOf(gifts);
  const several = total > 1;
  const full = total >= MAX_GIFTS;

  const station = useRef<HTMLDivElement>(null);
  /** Set to a row of the list, or to "Add another gift", when the button just pressed may go away or be turned off. */
  const refocus = useRef<number | 'add' | null>(null);
  useEffect(() => {
    const to = refocus.current;
    refocus.current = null;
    const focused = document.activeElement;
    if (to === null || !station.current || (focused !== document.body && !focused?.matches(':disabled'))) return;
    const row = station.current.querySelectorAll<HTMLElement>('.gift')[to === 'add' ? shown : to];
    const button = station.current.querySelector<HTMLElement>('.add:enabled');
    // The page stays where it is, as the new gift is what matters. A long list may have to scroll to its row.
    if (button && (to === 'add' || !row)) button.focus({ preventScroll: true });
    else row?.focus();
  }, [gifts]);

  const change = (next: (g: Gift) => Partial<Gift>) => setGifts((all) => all.map((g) => (g.id === gift.id ? { ...g, ...next(g) } : g)));
  const show = (index: number, of: Gift = gifts[index]) => {
    if (index === shown && of === gift) return;
    setPicked(index);
    // The paper is the same, and may be half typed.
    setText((t) => ({ ...t, ...perField((f) => (isPaper(f) ? t[f] : String({ ...START, ...of.sizes }[f]))) }));
  };
  const add = () => {
    refocus.current = 'add';
    // Often all gifts get the same ribbon.
    const { ribbon, ribbonColor } = gift;
    const next = { ...readList('').gifts[0], ribbon, ribbonColor, id: nextId.current++ };
    setGifts([...gifts, next]);
    show(gifts.length, next);
  };
  const setCount = (index: number, count: number) => {
    refocus.current = Math.min(index, gifts.length - (count > 0 ? 1 : 2));
    if (count > 0) return setGifts(gifts.map((g, i) => (i === index ? { ...g, count } : g)));
    const left = gifts.filter((_, i) => i !== index);
    setGifts(left);
    // The shown gift stays, or the one after it takes its place.
    const now = Math.min(shown - (index < shown ? 1 : 0), left.length - 1);
    if (index === shown) show(now, left[now]);
    else setPicked(now);
  };

  const edit = (field: Field, raw: string) => {
    setText((t) => ({ ...t, [field]: raw }));
    if (!isValid(field, raw)) return;
    const value = { [field]: Number(raw) };
    if (isPaper(field)) setPaper((p) => ({ ...p, ...value }));
    // The sides of a box are new ways now, a pouch is still a pouch. The ways picked for a whole list are not lost to a new roll.
    if (!isPaper(field) || !several) change((g) => ({ sizes: isPaper(field) ? g.sizes : { ...g.sizes, ...value }, way: g.way?.startsWith(TUBE) ? null : g.way }));
  };

  const pick = (next: Shape) => {
    if (next === shape) return;
    change(() => ({ shape: next, way: null }));
    setProgress(0);
  };

  const choices = useMemo(() => gifts.map((g) => choiceOf(g, paper)), [gifts, paper]);
  const { ways, way, ribbon } = choices[shown];
  const giftArea = SHAPES[shape].area({ ...gift.sizes, ...paper });
  const { sheet } = way;
  // Another shape keeps the ribbon, in a style that it can have.
  const styles = ribbonStyles(shape);
  const ribbonColor = RIBBON_COLORS.find((c) => c.id === gift.ribbonColor)!;
  const wrapped = useMemo(() => wrap(sheet, ribbon), [sheet, ribbon]);

  const layout = useMemo(() => layOutAll(choices.map((c) => c.way.sheet), gifts.map((g) => g.count), paper.rollWidth), [choices, gifts, paper]);
  const ribbons = useMemo(() => ribbonsToBuy(gifts, choices), [gifts, choices]);
  /** What the whole roll comes to with each way to wrap the shown gift: the best one on its own need not be the best on a list. */
  const totals = useMemo(() => {
    if (!several || ways.length < 2) return [];
    return ways.map((w) => (w === way ? layout : layOutAll(choices.map((c, i) => (i === shown ? w.sheet : c.way.sheet)), gifts.map((g) => g.count), paper.rollWidth)).total);
  }, [several, ways, way, layout, choices, shown, gifts, paper]);

  const kind = `${gift.id} ${shape} ${sheet.shape}`;
  const progress = folded.kind === kind ? Math.min(folded.progress, wrapped.steps.length - 1) : 0;
  const setProgress = (p: number) => setFolded({ kind, progress: p });

  const pickRibbon = (style: RibbonStyle | null) => {
    change(() => ({ ribbon: style }));
    if (style) setProgress(Infinity); // straight to the last step, to see it
  };

  const [playFrom, setPlayFrom] = useState<{ step: number } | null>(null);
  const showTying = () => {
    setPlayFrom({ step: wrapped.steps.findIndex((s) => s.title === 'Ribbon') - 1 });
    // On a phone the picture is further up.
    station.current?.querySelector('.stage')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const query = useMemo(() => {
    const said = gifts.map((g, i) => ({ ...g, way: choices[i].way === choices[i].ways[0] ? null : choices[i].way.id, ribbon: choices[i].ribbon }));
    return writeList({ gifts: said, shown, paper, pattern: pattern.id });
  }, [gifts, choices, shown, paper, pattern]);
  /** The query it opened with, until something is changed: just looking at a link does not replace one's own last gifts. */
  const untouched = useRef<string | null>(query);
  useEffect(() => {
    if (query === location.search) return;
    const timer = setTimeout(() => {
      history.replaceState(history.state, '', location.pathname + query + location.hash);
      if (query === untouched.current) return;
      untouched.current = null;
      keepLast(query);
    }, LINK_DELAY);
    return () => clearTimeout(timer);
  }, [query]);

  const input = (field: Field) => {
    const { label, min, max } = FIELDS[field];
    const bad = !isValid(field, text[field]);
    return (
      <label key={field} className="field">
        <span>{label}</span>
        <input type="number" inputMode="decimal" min={min} max={max} step="any" value={text[field]} aria-invalid={bad} onChange={(e) => edit(field, e.target.value)} />
        {bad && <small>{min} to {max} cm</small>}
      </label>
    );
  };

  /** Whole centimetres are close enough to buy by. Both are rounded before they are compared, so that the numbers add up. */
  const buy = Math.ceil(layout.total - 1e-6);
  const saved = Math.ceil(layout.oneByOne - 1e-6) - buy;
  const tools = (
    <div className="tools">
      <CopyLink query={query} />
      <button type="button" className="add" onClick={add} disabled={full}>Add another gift</button>
    </div>
  );

  return (
    <div className={several ? 'station several' : 'station'} ref={station}>
      <section className="stage" aria-label="3D view">
        <Scene sheet={sheet} wrap={wrapped} pattern={pattern} ribbonColor={ribbonColor.color} progress={progress} />
        <Steps key={`${kind} ${ribbon}`} steps={wrapped.steps} progress={progress} onProgress={setProgress} playFrom={playFrom} />
      </section>

      <aside className="panel">
        {several && (
          <div className="card card-list">
            <h2>Your gifts <small>{total}{full && ', the most a list can have'}</small></h2>
            <GiftRows gifts={gifts} choices={choices} shown={shown} full={full} onShow={show} onCount={setCount} />
            <div className="result" aria-live="polite">
              <span>{!buy ? 'None of them fits this roll' : layout.tooBig.length ? 'For those that fit, buy' : 'For all of them, buy'}</span>
              <strong>{buy} cm of roll</strong>
              <span>{paper.rollWidth} cm wide{buy >= 100 && ` · ${buy / 100} m long`}{saved > 0 && ` · ${saved} cm less than cutting one after another`}</span>
              {ribbons.map((r) => (
                <span key={`${r.name} ${r.width}`} className="result-ribbon"><i style={{ background: r.color }} />{r.name} ribbon, {r.width} cm wide: <b>{r.length} cm</b></span>
              ))}
            </div>
            {layout.tooBig.length > 0 && (
              <p className="warn">Not counted, as {layout.tooBig.length > 1 ? 'they are' : 'it is'} too big for this roll: gift {layout.tooBig.map((i) => i + 1).join(', ')}.</p>
            )}
            {tools}
          </div>
        )}
        <div className="card card-box">
          <h2>{several ? `Gift ${shown + 1}` : 'Your gift'} <small>cm</small></h2>
          <div className="shapes" role="group" aria-label="Shape">
            {(Object.keys(SHAPES) as Shape[]).map((s) => <button key={s} type="button" aria-pressed={s === shape} onClick={() => pick(s)}>{SHAPES[s].name}</button>)}
          </div>
          <div className="fields">{SHAPES[shape].fields.map(input)}</div>
          <div className="result" aria-live="polite">
            <span>Cut a sheet of</span>
            <strong>{cmUp(sheet.around)} × {cmUp(sheet.along)} cm</strong>
            <span>{cmUp(sheet.cut)}{several ? ' cm of roll on its own · ' : ' cm of roll · '}{Math.ceil(sheet.area)} cm² of paper for a {Math.ceil(giftArea)} cm² {SHAPES[shape].noun}</span>
            {ribbon && <span className="result-ribbon">Ribbon: <b>{ribbonLength(sheet, ribbon)} cm</b>, bow included</span>}
            {way.first && <b>{way.first}</b>}
        </div>
        {!sheet.fits && <p className="warn">This roll is too narrow. You need one at least {cmUp(acrossSize(sheet))} cm wide, or several sheets taped together.</p>}
        {!several && tools}
        </div>

        <div className="card card-paper">
          <h2>Your paper <small>cm</small></h2>
          <div className="fields">{PAPER_FIELDS.map(input)}</div>
          <div className="patterns" role="group" aria-label="Pattern">
            {PATTERNS.map((p) => <button key={p.id} type="button" aria-pressed={p === pattern} onClick={() => setPattern(p)}>{p.name}</button>)}
        </div>

        <h2>Ribbon{several && <small> for gift {shown + 1}</small>}</h2>
        <div className="patterns" role="group" aria-label="Ribbon">
          {[null, ...styles].map((s) => <button key={s} type="button" aria-pressed={s === ribbon} onClick={() => pickRibbon(s)}>{s ? RIBBON_NAMES[s] : 'None'}</button>)}
        </div>
        {ribbon && (
          <div className="patterns" role="group" aria-label="Ribbon colour">
            {RIBBON_COLORS.map((c) => (
              <button key={c.id} type="button" aria-pressed={c === ribbonColor} onClick={() => change(() => ({ ribbonColor: c.id }))}><i style={{ background: c.color }} />{c.name}</button>
            ))}
            <button type="button" onClick={showTying}>Show how to tie it</button>
          </div>
        )}

        {ways.length > 1 && (
          <>
            <h2>Ways to wrap {several ? `gift ${shown + 1}` : 'it'}</h2>
            <div className="options">
              {ways.map(({ id, name, why, note, sheet: o }, i) => (
                <button key={id} type="button" aria-pressed={id === way.id} onClick={() => change(() => ({ way: id }))}>
                  <b>{name}{i === 0 && <em>{several ? 'best on its own' : 'best'}</em>}</b>
                  {i === 0 && why && <span>{why}</span>}
                  {note && <span>{note}</span>}
                  <span>{cmUp(o.around)} × {cmUp(o.along)} cm · {o.fits ? `${cmUp(o.cut)} cm of roll` : 'does not fit the roll'}</span>
                  {several && o.fits && <span>All gifts together: {Math.ceil(totals[i] - 1e-6)} cm of roll</span>}
                </button>
              ))}
            </div>
          </>
        )}
        </div>
      </aside>

      {several && layout.lengths.length > 0 && (
        <section className="cut cut-all">
          <h2>Cutting plan for all gifts</h2>
          <p>{layout.lengths.length > 1 ? 'Cut the roll across into these lengths, then cut each into its pieces.' : 'Cut this length off the roll, then cut it into its pieces.'} Every cut goes straight from edge to edge. The numbers are those on your list.</p>
          <RollPlan layout={layout} gifts={gifts} choices={choices} shown={shown} rollWidth={paper.rollWidth} onShow={show} />
        </section>
      )}

      <section className="cut">
        <h2>{several ? <>Folds of gift {shown + 1} <small>{nameOf(gift)}, cut on its own</small></> : 'Cutting plan'}</h2>
        <CutPlan sheet={sheet} wrap={wrapped} rollWidth={paper.rollWidth} />
      </section>
    </div>
  );
}
