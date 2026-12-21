// The step slider under the scene: drag to fold, click a step to watch it, or play them all.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Step } from '../lib/steps';

const SECONDS_PER_STEP = 1.6;

interface Props {
  steps: Step[];
  progress: number;
  onProgress: (p: number) => void;
}

export default function Steps({ steps, progress, onProgress }: Props) {
  const last = steps.length - 1;
  const [playing, setPlaying] = useState(false);
  const frame = useRef(0);

  const stop = () => {
    cancelAnimationFrame(frame.current);
    setPlaying(false);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const animate = (from: number, to: number) => {
    stop();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return onProgress(to);
    // A jump over several steps does not take longer than two of them, unless it is the full play.
    const speed = Math.max(1, from === 0 && to === last ? 1 : Math.abs(to - from) / 2) / SECONDS_PER_STEP;
    const start = performance.now();
    setPlaying(true);
    const tick = (now: number) => {
      const moved = (Math.max(0, now - start) / 1000) * speed;
      const p = to > from ? Math.min(to, from + moved) : Math.max(to, from - moved);
      onProgress(p);
      if (p === to) setPlaying(false);
      else frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  // While a step is being folded, its own text shows.
  const current = Math.ceil(progress - 1e-6);
  return (
    <div className="steps">
      <div className="steps-bar">
        <button type="button" className="play" onClick={() => (playing ? stop() : animate(progress >= last ? 0 : progress, last))}>
          {playing ? 'Pause' : progress >= last ? 'Replay' : 'Play'}
        </button>
        <input type="range" min={0} max={last} step={0.01} value={progress} aria-label="Folding progress"
          aria-valuetext={steps[current].title} onChange={(e) => { stop(); onProgress(Number(e.target.value)); }} />
      </div>
      {/* On a phone, more than eight numbers go in two rows. */}
      <ol style={{ '--columns': steps.length > 8 ? Math.ceil(steps.length / 2) : steps.length } as CSSProperties}>
        {steps.map((s, i) => (
          <li key={s.title}>
            <button type="button" aria-current={i === current ? 'step' : undefined} aria-label={`${i + 1}. ${s.title}`} onClick={() => animate(progress, i)}>
              {i + 1}<span>. {s.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <p><b>{steps[current].title}.</b> {steps[current].text}</p>
    </div>
  );
}
