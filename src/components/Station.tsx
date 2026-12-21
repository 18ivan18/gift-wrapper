import { useMemo, useState } from 'react';
import { cm, cmUp } from '../lib/format';
import { PATTERNS } from '../lib/patterns';
import { acrossSize, boxArea, cylinderArea, cylinderSheet, sheetOptions, type Sheet } from '../lib/sheet';
import { wrap } from '../lib/wrap';
import CutPlan from './CutPlan';
import Scene from './Scene';
import Steps from './Steps';

const FIELDS = {
  x: { label: 'x', min: 1, max: 200 },
  y: { label: 'y', min: 1, max: 200 },
  z: { label: 'z', min: 1, max: 200 },
  diameter: { label: 'Diameter', min: 1, max: 200 },
  length: { label: 'Height', min: 1, max: 200 },
  rollWidth: { label: 'Roll width', min: 10, max: 300 },
  seam: { label: 'Seam overlap', min: 0, max: 20 },
  endOverlap: { label: 'End overlap', min: 0, max: 20 },
} as const;
type Field = keyof typeof FIELDS;
type Values = Record<Field, number>;

const SHAPES = {
  box: { name: 'Box', fields: ['x', 'y', 'z'] },
  cylinder: { name: 'Cylinder', fields: ['diameter', 'length'] },
} as const satisfies Record<Sheet['shape'], { name: string; fields: readonly Field[] }>;
type Shape = keyof typeof SHAPES;

const START: Values = { x: 30, y: 20, z: 10, diameter: 8, length: 12, rollWidth: 70, seam: 2, endOverlap: 2 };

export default function Station() {
  // What is typed, and the last values that made sense: a half-typed number does not break the scene.
  const [text, setText] = useState(() => Object.fromEntries(Object.entries(START).map(([k, v]) => [k, String(v)])) as Record<Field, string>);
  const [values, setValues] = useState(START);
  const [shape, setShape] = useState<Shape>('box');
  const [choice, setChoice] = useState(0);
  const [progress, setProgress] = useState(0);
  const [pattern, setPattern] = useState(PATTERNS[0]);

  const isValid = (field: Field, raw: string) => {
    const n = Number(raw);
    return raw.trim() !== '' && n >= FIELDS[field].min && n <= FIELDS[field].max;
  };
  const edit = (field: Field, raw: string) => {
    setText((t) => ({ ...t, [field]: raw }));
    if (!isValid(field, raw)) return;
    setValues((v) => ({ ...v, [field]: Number(raw) }));
    setChoice(0);
  };

  const pick = (next: Shape) => {
    if (next === shape) return;
    setShape(next);
    setChoice(0);
    setProgress(0);
  };

  const options = useMemo<Sheet[]>(
    () => (shape === 'box' ? sheetOptions([values.x, values.y, values.z], values) : [cylinderSheet(values.diameter, values.length, values)]),
    [shape, values],
  );
  const giftArea = shape === 'box' ? boxArea([values.x, values.y, values.z]) : cylinderArea(values.diameter, values.length);
  const sheet = options[choice] ?? options[0];
  const wrapped = useMemo(() => wrap(sheet), [sheet]);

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
        </div>

        <div className="card card-paper">
          <h2>Your paper <small>cm</small></h2>
          <div className="fields">{(['rollWidth', 'seam', 'endOverlap'] as const).map(input)}</div>
          <div className="patterns" role="group" aria-label="Pattern">
            {PATTERNS.map((p) => <button key={p.id} type="button" aria-pressed={p === pattern} onClick={() => setPattern(p)}>{p.name}</button>)}
        </div>

        {options.length > 1 && (
          <>
            <h2>Ways to wrap it</h2>
            <div className="options">
              {options.map((o, i) => (
                <button key={o.length} type="button" aria-pressed={o === sheet} onClick={() => setChoice(i)}>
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
