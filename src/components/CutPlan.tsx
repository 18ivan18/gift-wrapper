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
  const { from, to, label } = wrap.spot;
  const [bx, by] = at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);

  return (
    <svg className="plan" viewBox={`${-pad} ${-pad} ${wide + pad * 1.5} ${high + pad * 1.5}`} role="img"
      aria-label={`Cutting plan: a sheet of ${cmUp(o.around)} by ${cmUp(o.along)} cm, using ${cmUp(o.cut)} cm of the roll`} fontSize={3 * u}>
      <rect className="plan-roll" width={wide} height={rollWidth} />
      <rect className="plan-sheet" width={o.cut} height={across} />
      {wrap.folds.map((ends, i) => <polyline key={i} className="plan-fold" points={path(ends)} />)}
      <polygon className="plan-box" points={path([from, [to[0], from[1]], to, [from[0], to[1]]])} />
      <text x={bx} y={by} textAnchor="middle" dominantBaseline="middle">{label}</text>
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
