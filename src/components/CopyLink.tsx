// Copies the link to this gift, or shows it to be copied by hand when the browser does not allow that.
import { useEffect, useState } from 'react';

export default function CopyLink({ query }: { query: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'byHand'>('idle');
  // Not the address bar's own: that one follows a moment later.
  const link = location.origin + location.pathname + query;

  useEffect(() => {
    if (state !== 'copied') return;
    const timer = setTimeout(() => setState('idle'), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  // The copied link is no longer the one to this gift.
  useEffect(() => setState((s) => (s === 'copied' ? 'idle' : s)), [link]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link); // there is no clipboard at all on a page without https
      setState('copied');
    } catch {
      setState('byHand');
    }
  };

  return (
    <div className="share">
      <button type="button" onClick={copy}><span aria-live="polite">{state === 'copied' ? 'Link copied ✓' : 'Copy link'}</span></button>
      {state === 'byHand' && (
        <label className="field">
          <span>Your browser did not allow copying. Copy the link from here:</span>
          <input type="text" readOnly autoFocus value={link} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </div>
  );
}
