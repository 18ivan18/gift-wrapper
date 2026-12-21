import { useEffect, useMemo, useState } from 'react';
import { FIELDS, isValid, PAPER_FIELDS, perField, SHAPES, type Field, type Shape } from '../lib/form';
import { cm, cmUp } from '../lib/format';
import { readLink, writeLink } from '../lib/link';
import { PATTERNS } from '../lib/patterns';
import { acrossSize, boxArea, cylinderArea, cylinderSheet, sheetOptions, type Sheet } from '../lib/sheet';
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
  /** The side the tube runs along, if another way than the best one was picked. */
  const [tube, setTube] = useState(start.tube);
  const [progress, setProgress] = useState(0);
  const [pattern, setPattern] = useState(() => PATTERNS.find((p) => p.id === start.pattern)!);

  const edit = (field: Field, raw: string) => {
    setText((t) => ({ ...t, [field]: raw }));
    if (!isValid(field, raw)) return;
    setValues((v) => ({ ...v, [field]: Number(raw) }));
    setTube(null);
  };

  const pick = (next: Shape) => {
    if (next === shape) return;
    setShape(next);
    setTube(null);
    setProgress(0);
  };

  const options = useMemo<Sheet[]>(
    () => (shape === 'box' ? sheetOptions([values.x, values.y, values.z], values) : [cylinderSheet(values.diameter, values.length, values)]),
    [shape, values],
  );
  const giftArea = shape === 'box' ? boxArea([values.x, values.y, values.z]) : cylinderArea(values.diameter, values.length);
  const sheet = options.find((o) => o.length === tube) ?? options[0];
  const wrapped = useMemo(() => wrap(sheet), [sheet]);

  const query = writeLink({ shape, values, pattern: pattern.id, tube: sheet === options[0] ? null : sheet.length });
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
        <Scene sheet={sheet} wrap={wrapped} pattern={pattern} progress={progress} />
        <Steps key={shape} steps={wrapped.steps} progress={progress} onProgress={setProgress} />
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
            <span>{cmUp(sheet.cut)} cm of roll · {Math.ceil(sheet.area)} cm² of paper for a {Math.ceil(giftArea)} cm² {shape}</span>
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

        {options.length > 1 && (
          <>
            <h2>Ways to wrap it</h2>
            <div className="options">
              {options.map((o, i) => (
                <button key={o.length} type="button" aria-pressed={o === sheet} onClick={() => setTube(o.length)}>
                  <b>Tube along the {cm(o.length)} cm side{i === 0 && <em>best</em>}</b>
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
