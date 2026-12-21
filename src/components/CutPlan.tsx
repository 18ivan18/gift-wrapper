// The sheet drawn flat on the roll, to scale: where to cut, where the box goes, where the folds land.
import { foldLines, pieces, type P2 } from '../lib/fold';
import { acrossSize, type Sheet } from '../lib/sheet';
import { cm } from '../lib/format';

export default function CutPlan({ sheet: o, rollWidth }: { sheet: Sheet; rollWidth: number }) {
  const across = acrossSize(o);
  const high = Math.max(rollWidth, across);
  const wide = o.cut * 1.18; // a bit of the roll beyond the cut
  const u = Math.max(high, wide) / 100; // drawing unit, so text and gaps scale with the sheet
  const pad = 9 * u;
  // Sheet (s, t) to the drawing: the roll runs left to right, its width goes down.
  const at = ([s, t]: P2): P2 => (o.across === 'around' ? [t + o.along / 2, s + o.around / 2] : [s + o.around / 2, t + o.along / 2]);
  const path = (points: P2[]) => points.map((p) => at(p).join(',')).join(' ');
  const [, , left, right] = foldLines(o);
  const half = o.length / 2;
  const [bx, by] = at([0, 0]);

  return (
    <svg className="plan" viewBox={`${-pad} ${-pad} ${wide + pad * 1.5} ${high + pad * 1.5}`} role="img"
      aria-label={`Cutting plan: a sheet of ${cm(o.around)} by ${cm(o.along)} cm, using ${cm(o.cut)} cm of the roll`} fontSize={3 * u}>
      <rect className="plan-roll" width={wide} height={rollWidth} />
      <rect className="plan-sheet" width={o.cut} height={across} />
      {pieces(o).map((p, i) => <polygon key={i} className="plan-fold" points={path(p.corners)} />)}
      <polygon className="plan-box" points={path([[left, -half], [right, -half], [right, half], [left, half]])} />
      <text x={bx} y={by} textAnchor="middle" dominantBaseline="middle">box here</text>
      <line className="plan-cut" x1={o.cut} x2={o.cut} y1={-3 * u} y2={high} />
      <text x={o.cut / 2} y={-3 * u} textAnchor="middle">{cm(o.cut)} cm of roll</text>
      <text textAnchor="middle" transform={`translate(${-3 * u} ${across / 2}) rotate(-90)`}>{cm(across)} cm</text>
      {o.fits && rollWidth - across > 4 * u && (
        <text className="plan-note" x={o.cut / 2} y={(rollWidth + across) / 2} textAnchor="middle" dominantBaseline="middle">
          trim {cm(rollWidth - across)} cm
        </text>
      )}
    </svg>
  );
}
