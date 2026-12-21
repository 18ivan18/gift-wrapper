import { useEffect, useMemo, useState } from 'react';
import { FIELDS, isValid, PAPER_FIELDS, perField, SHAPES, type Field, type Shape } from '../lib/form';
import { cmUp } from '../lib/format';
import { readLink, writeLink } from '../lib/link';
import { PATTERNS } from '../lib/patterns';
import { RIBBON_COLORS, RIBBON_NAMES, ribbonLength, ribbonStyles, type RibbonStyle } from '../lib/ribbon';
import { acrossSize } from '../lib/sheet';
import { TUBE, type Way } from '../lib/ways';
import { wrap } from '../lib/wrap';
import CopyLink from './CopyLink';
import CutPlan from './CutPlan';
import Scene from './Scene';
import Steps from './Steps';

/** Long enough to skip the numbers in between while typing; browsers also limit how often the address may change. */
const LINK_DELAY = 400;

export default function Station() {
  const [start] = useState(() => readLink(location.search));
  // What is typed, and the last values that made sense: a half-typed number does not break the scene.
  const [text, setText] = useState(() => perField((f) => String(start.values[f])));
  const [values, setValues] = useState(start.values);
  const [shape, setShape] = useState(start.shape);
  /** The id of the way to wrap it, if another one than the best was picked. */
  const [wayId, setWayId] = useState(start.way);
  /** How far it is folded, and which kind of folding that is: another kind starts from the flat sheet. */
  const [folded, setFolded] = useState({ kind: '', progress: 0 });
  const [pattern, setPattern] = useState(() => PATTERNS.find((p) => p.id === start.pattern)!);
  const [ribbonPicked, setRibbonPicked] = useState(start.ribbon);
  const [ribbonColor, setRibbonColor] = useState(() => RIBBON_COLORS.find((c) => c.id === start.ribbonColor)!);

  const edit = (field: Field, raw: string) => {
    setText((t) => ({ ...t, [field]: raw }));
    if (!isValid(field, raw)) return;
    setValues((v) => ({ ...v, [field]: Number(raw) }));
    // The sides of a box are new ways now, a pouch is still a pouch.
    setWayId((id) => (id?.startsWith(TUBE) ? null : id));
  };

  const pick = (next: Shape) => {
    if (next === shape) return;
    setShape(next);
    setWayId(null);
    setProgress(0);
  };

  const ways = useMemo<Way[]>(() => SHAPES[shape].ways(values), [shape, values]);
  const giftArea = SHAPES[shape].area(values);
  const way = ways.find((w) => w.id === wayId) ?? ways[0];
  const { sheet } = way;
  // Another shape keeps the ribbon, in a style that it can have.
  const styles = ribbonStyles(shape);
  const ribbon = ribbonPicked && (styles.find((s) => s === ribbonPicked) ?? styles[0]);
  const wrapped = useMemo(() => wrap(sheet, ribbon), [sheet, ribbon]);

  const kind = `${shape} ${sheet.shape}`;
  const progress = folded.kind === kind ? Math.min(folded.progress, wrapped.steps.length - 1) : 0;
  const setProgress = (p: number) => setFolded({ kind, progress: p });

  const pickRibbon = (style: RibbonStyle | null) => {
    setRibbonPicked(style);
    if (style) setProgress(Infinity); // straight to the last step, to see it
  };

  const query = writeLink({ shape, values, pattern: pattern.id, way: way === ways[0] ? null : way.id, ribbon, ribbonColor: ribbonColor.id });
  useEffect(() => {
    if (query === location.search) return;
    const timer = setTimeout(() => history.replaceState(history.state, '', location.pathname + query + location.hash), LINK_DELAY);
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

  return (
    <div className="station">
      <section className="stage" aria-label="3D view">
        <Scene sheet={sheet} wrap={wrapped} pattern={pattern} ribbonColor={ribbonColor.color} progress={progress} />
        <Steps key={`${kind} ${ribbon}`} steps={wrapped.steps} progress={progress} onProgress={setProgress} />
      </section>

      <aside className="panel">
        <div className="card card-box">
          <h2>Your gift <small>cm</small></h2>
          <div className="shapes" role="group" aria-label="Shape">
            {(Object.keys(SHAPES) as Shape[]).map((s) => <button key={s} type="button" aria-pressed={s === shape} onClick={() => pick(s)}>{SHAPES[s].name}</button>)}
          </div>
          <div className="fields">{SHAPES[shape].fields.map(input)}</div>
          <div className="result" aria-live="polite">
            <span>Cut a sheet of</span>
            <strong>{cmUp(sheet.around)} × {cmUp(sheet.along)} cm</strong>
            <span>{cmUp(sheet.cut)} cm of roll · {Math.ceil(sheet.area)} cm² of paper for a {Math.ceil(giftArea)} cm² {SHAPES[shape].noun}</span>
            {ribbon && <span className="result-ribbon">Ribbon: <b>{ribbonLength(sheet, ribbon)} cm</b>, bow included</span>}
            {way.first && <b>{way.first}</b>}
        </div>
        {!sheet.fits && <p className="warn">This roll is too narrow. You need one at least {cmUp(acrossSize(sheet))} cm wide, or several sheets taped together.</p>}
        <CopyLink query={query} />
        </div>

        <div className="card card-paper">
          <h2>Your paper <small>cm</small></h2>
          <div className="fields">{PAPER_FIELDS.map(input)}</div>
          <div className="patterns" role="group" aria-label="Pattern">
            {PATTERNS.map((p) => <button key={p.id} type="button" aria-pressed={p === pattern} onClick={() => setPattern(p)}>{p.name}</button>)}
        </div>

        <h2>Ribbon</h2>
        <div className="patterns" role="group" aria-label="Ribbon">
          {[null, ...styles].map((s) => <button key={s} type="button" aria-pressed={s === ribbon} onClick={() => pickRibbon(s)}>{s ? RIBBON_NAMES[s] : 'None'}</button>)}
        </div>
        {ribbon && (
          <div className="patterns" role="group" aria-label="Ribbon colour">
            {RIBBON_COLORS.map((c) => (
              <button key={c.id} type="button" aria-pressed={c === ribbonColor} onClick={() => setRibbonColor(c)}><i style={{ background: c.color }} />{c.name}</button>
            ))}
          </div>
        )}

        {ways.length > 1 && (
          <>
            <h2>Ways to wrap it</h2>
            <div className="options">
              {ways.map(({ id, name, why, note, sheet: o }, i) => (
                <button key={id} type="button" aria-pressed={id === way.id} onClick={() => setWayId(id)}>
                  <b>{name}{i === 0 && <em>best</em>}</b>
                  {i === 0 && why && <span>{why}</span>}
                  {note && <span>{note}</span>}
                  <span>{cmUp(o.around)} × {cmUp(o.along)} cm · {o.fits ? `${cmUp(o.cut)} cm of roll` : 'does not fit the roll'}</span>
                </button>
              ))}
            </div>
          </>
        )}
        </div>
      </aside>

      <section className="cut">
        <h2>Cutting plan</h2>
        <CutPlan sheet={sheet} wrap={wrapped} rollWidth={values.rollWidth} />
      </section>
    </div>
  );
}
