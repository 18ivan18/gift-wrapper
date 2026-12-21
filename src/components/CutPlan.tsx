// The sheet drawn flat on the roll, to scale: where to cut, where the box goes, where the folds land.
import type { P2 } from '../lib/fold';
import { acrossSize, type Sheet } from '../lib/sheet';
import { cm, cmUp } from '../lib/format';
import type { Wrap } from '../lib/wrap';

export default function CutPlan({ sheet: o, wrap, rollWidth }: { sheet: Sheet; wrap: Wrap; rollWidth: number }) {
  const across = acrossSize(o);
  const high = Math.max(rollWidth, across);
  const wide = o.cut * 1.18; // a bit of the roll beyond the cut
  const u = Math.max(high, wide) / 100; // drawing unit, so text and gaps scale with the sheet
  const pad = 9 * u;
  // Sheet (s, t) to the drawing: the roll runs left to right, its width goes down.
  const at = ([s, t]: P2): P2 => (o.across === 'around' ? [t + o.along / 2, s + o.around / 2] : [s + o.around / 2, t + o.along / 2]);
  const path = (points: P2[]) => points.map((p) => at(p).join(',')).join(' ');
  const { from, to, label, outline = [from, [to[0], from[1]], to, [from[0], to[1]]] } = wrap.spot;
  const [bx, by] = at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);

  // Too narrow for its name, the gift has it written along its side.
  const [spotWide, spotHigh] = at(from).map((v, i) => Math.abs(at(to)[i] - v));
  const upright = spotWide < 1.7 * label.length * u && spotHigh > spotWide;
  // The name of a marked line runs along it, up to its end, where the gift is not in the way.
  const [m0, m1] = wrap.mark ? wrap.mark.line.map(at) : [];

  return (
    <svg className="plan" viewBox={`${-pad} ${-pad} ${wide + pad * 1.5} ${high + pad * 1.5}`} role="img"
      aria-label={`Cutting plan: a sheet of ${cmUp(o.around)} by ${cmUp(o.along)} cm, using ${cmUp(o.cut)} cm of the roll`} fontSize={3 * u}>
      <rect className="plan-roll" width={wide} height={rollWidth} />
      <rect className="plan-sheet" width={o.cut} height={across} />
      {wrap.folds.map((ends, i) => <polyline key={i} className="plan-fold" points={path(ends)} />)}
      <polygon className="plan-box" points={path(outline)} />
      {wrap.mark && (
        <>
          <line className="plan-mark" x1={m0[0]} y1={m0[1]} x2={m1[0]} y2={m1[1]} />
          <text textAnchor="end" transform={`translate(${m1.join(' ')}) rotate(${m0[0] === m1[0] ? 90 : 0})`} dx={-1.5 * u} dy={-1.4 * u}>{wrap.mark.label}</text>
        </>
      )}
      <text transform={`translate(${bx} ${by}) rotate(${upright ? -90 : 0})`} textAnchor="middle" dominantBaseline="middle">{label}</text>
      <line className="plan-cut" x1={o.cut} x2={o.cut} y1={-3 * u} y2={high} />
      <text x={o.cut / 2} y={-3 * u} textAnchor="middle">{cmUp(o.cut)} cm of roll</text>
      <text textAnchor="middle" transform={`translate(${-3 * u} ${across / 2}) rotate(-90)`}>{cmUp(across)} cm</text>
      {o.fits && rollWidth - across > 4 * u && (
        <text className="plan-note" x={o.cut / 2} y={(rollWidth + across) / 2} textAnchor="middle" dominantBaseline="middle">
          trim {cm(rollWidth - Number(cmUp(across)))} cm
        </text>
      )}
    </svg>
  );
}
